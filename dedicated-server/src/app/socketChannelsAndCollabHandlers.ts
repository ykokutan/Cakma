import crypto from 'crypto';
import type { Socket } from 'socket.io';
import type { DedicatedScheduledMessage, DedicatedStoredChannel, DedicatedWebhook } from '../storage.js';
import type { DedicatedServerContext, DedicatedUser } from '../types.js';
import { dedicatedCreateChannelSchema, validateSocketPayload } from '../validation/index.js';

export function registerDedicatedChannelsAndCollabHandlers(
  socket: Socket,
  user: DedicatedUser,
  ctx: DedicatedServerContext
): void {
  const { io, serverChannels, serverCategories, dedicatedWebhooks, dedicatedScheduledMessages } = ctx;

  socket.on('create_channel', (rawPayload: unknown) => {
    if (user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Kanal oluşturmak için yönetici yetkisi gerekir.' });
    }
    const parsed = validateSocketPayload(dedicatedCreateChannelSchema, rawPayload);
    if (!parsed) return;
    const { name, type, categoryId, topic, isLocked, password, collabMode } = parsed;
    const cleanName = name.trim().slice(0, 48);
    if (!cleanName) return;
    const chType: DedicatedStoredChannel['type'] = type || 'text';
    const validCatId =
      typeof categoryId === 'string' && serverCategories.some((c) => c.id === categoryId) ? categoryId : null;
    const newCh: DedicatedStoredChannel = {
      id: `ch-${chType}-${Date.now()}`,
      name:
        chType === 'voice' || chType === 'stage'
          ? cleanName
          : cleanName.toLowerCase().replace(/\s+/g, '-').slice(0, 32),
      type: chType,
      serverId: 'dedicated-server-root',
      categoryId: validCatId,
      position: serverChannels.length,
      ...(typeof topic === 'string' && topic.trim() ? { topic: topic.trim().slice(0, 100) } : {}),
      ...(isLocked ? { isLocked: true } : {}),
      ...(typeof password === 'string' && password.trim() ? { password: password.trim() } : {}),
      ...(chType === 'wiki' || chType === 'kanban'
        ? {
            collabMode: collabMode === 'admins_only' ? 'admins_only' : 'members',
            ...(chType === 'wiki' ? { wikiPages: [] } : { kanbanCards: [] }),
          }
        : {}),
    };
    serverChannels.push(newCh);
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('wiki_page_upsert', (raw: Record<string, unknown>) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'wiki') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') {
      return socket.emit('server_action_error', { message: 'Bu Wiki kanalını yalnızca yöneticiler düzenleyebilir.' });
    }
    const title = String(raw.title || '').trim().slice(0, 100);
    const content = String(raw.content || '').slice(0, 40_000);
    if (!title) return;
    if (!Array.isArray(ch.wikiPages)) ch.wikiPages = [];
    const now = new Date().toISOString();
    const existing = raw.pageId ? ch.wikiPages.find((p) => p.id === String(raw.pageId)) : undefined;
    if (existing) {
      if (existing.content !== content) {
        existing.revisions = [
          {
            id: `rev-${Date.now()}`,
            content: existing.content,
            editedBy: existing.updatedBy,
            editedAt: existing.updatedAt,
            summary: raw.summary ? String(raw.summary).slice(0, 120) : undefined,
          },
          ...(existing.revisions || []),
        ].slice(0, 15);
      }
      existing.title = title;
      existing.content = content;
      existing.updatedBy = user.username;
      existing.updatedAt = now;
    } else {
      ch.wikiPages.push({
        id: `wiki-${Date.now()}`,
        title,
        slug: title.toLowerCase().replace(/\s+/g, '-').slice(0, 60),
        content,
        updatedBy: user.username,
        updatedAt: now,
        revisions: [],
      });
    }
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('wiki_page_delete', (raw: Record<string, unknown>) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'wiki') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    ch.wikiPages = (ch.wikiPages || []).filter((p) => p.id !== String(raw.pageId || ''));
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('wiki_page_restore_revision', (raw: Record<string, unknown>) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'wiki') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    const page = (ch.wikiPages || []).find((p) => p.id === String(raw.pageId || ''));
    const rev = page?.revisions?.find((r) => r.id === String(raw.revisionId || ''));
    if (!page || !rev) return;
    page.revisions = [
      {
        id: `rev-${Date.now()}`,
        content: page.content,
        editedBy: page.updatedBy,
        editedAt: page.updatedAt,
        summary: 'Sürüm geri alma öncesi yedek',
      },
      ...(page.revisions || []),
    ].slice(0, 15);
    page.content = rev.content;
    page.updatedBy = user.username;
    page.updatedAt = new Date().toISOString();
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('kanban_card_upsert', (raw: Record<string, unknown>) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'kanban') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    const title = String(raw.title || '').trim().slice(0, 140);
    if (!title) return;
    const columnId = raw.columnId === 'in_progress' || raw.columnId === 'done' ? raw.columnId : 'todo';
    if (!Array.isArray(ch.kanbanCards)) ch.kanbanCards = [];
    const now = new Date().toISOString();
    const existing = raw.cardId ? ch.kanbanCards.find((c) => c.id === String(raw.cardId)) : undefined;
    if (existing) {
      existing.title = title;
      existing.description = raw.description ? String(raw.description).slice(0, 2000) : undefined;
      existing.columnId = columnId;
      existing.assigneeUsername = raw.assigneeUsername ? String(raw.assigneeUsername).slice(0, 48) : undefined;
      existing.dueDate = raw.dueDate ? String(raw.dueDate).slice(0, 24) : undefined;
      existing.labels = Array.isArray(raw.labels) ? raw.labels.map(String).slice(0, 5) : undefined;
      existing.updatedAt = now;
    } else {
      ch.kanbanCards.push({
        id: `kbn-${Date.now()}`,
        title,
        description: raw.description ? String(raw.description).slice(0, 2000) : undefined,
        columnId,
        assigneeUsername: raw.assigneeUsername ? String(raw.assigneeUsername).slice(0, 48) : undefined,
        dueDate: raw.dueDate ? String(raw.dueDate).slice(0, 24) : undefined,
        labels: Array.isArray(raw.labels) ? raw.labels.map(String).slice(0, 5) : undefined,
        position: ch.kanbanCards.filter((c) => c.columnId === columnId).length,
        createdBy: user.username,
        updatedAt: now,
      });
    }
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('kanban_card_move', (raw: Record<string, unknown>) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'kanban') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    const card = (ch.kanbanCards || []).find((c) => c.id === String(raw.cardId || ''));
    if (!card) return;
    card.columnId = raw.toColumnId === 'in_progress' || raw.toColumnId === 'done' ? raw.toColumnId : 'todo';
    card.position = typeof raw.toPosition === 'number' ? raw.toPosition : card.position;
    card.updatedAt = new Date().toISOString();
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('kanban_card_delete', (raw: Record<string, unknown>) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = serverChannels.find((c) => c.id === String(raw.channelId || ''));
    if (!ch || ch.type !== 'kanban') return;
    if (ch.collabMode === 'admins_only' && user.role !== 'admin') return;
    ch.kanbanCards = (ch.kanbanCards || []).filter((c) => c.id !== String(raw.cardId || ''));
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('delete_channel', ({ channelId }: { channelId: string }) => {
    if (user.role !== 'admin' || !channelId) return;
    const idx = serverChannels.findIndex((c) => c.id === channelId);
    if (idx === -1) return;
    serverChannels.splice(idx, 1);
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('create_category', ({ name }: { name: string }) => {
    if (user.role !== 'admin') return;
    const cleanName = String(name || '').trim().slice(0, 40);
    if (!cleanName || serverCategories.length >= 25) return;
    serverCategories.push({
      id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      position: serverCategories.length,
    });
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('rename_category', ({ categoryId, name }: { categoryId: string; name: string }) => {
    if (user.role !== 'admin') return;
    const cat = serverCategories.find((c) => c.id === categoryId);
    const cleanName = String(name || '').trim().slice(0, 40);
    if (!cat || !cleanName) return;
    cat.name = cleanName;
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on('delete_category', ({ categoryId }: { categoryId: string }) => {
    if (user.role !== 'admin') return;
    const idx = serverCategories.findIndex((c) => c.id === categoryId);
    if (idx === -1) return;
    serverCategories.splice(idx, 1);
    serverChannels.forEach((ch) => {
      if (ch.categoryId === categoryId) ch.categoryId = null;
    });
    ctx.persistDedicatedState();
    io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
  });

  socket.on(
    'reorder_channels',
    ({
      updates,
      categoryOrder,
    }: {
      updates?: Array<{ channelId?: string; categoryId?: string | null; position?: number }>;
      categoryOrder?: string[];
    }) => {
      if (user.role !== 'admin') return;
      if (Array.isArray(updates)) {
        const validCats = new Set(serverCategories.map((c) => c.id));
        for (const upd of updates) {
          if (!upd || typeof upd.channelId !== 'string') continue;
          const ch = serverChannels.find((c) => c.id === upd.channelId);
          if (!ch) continue;
          if (upd.categoryId === null || upd.categoryId === '') ch.categoryId = null;
          else if (typeof upd.categoryId === 'string' && validCats.has(upd.categoryId)) ch.categoryId = upd.categoryId;
          if (typeof upd.position === 'number' && Number.isFinite(upd.position)) {
            ch.position = Math.max(0, Math.floor(upd.position));
          }
        }
        serverChannels.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      }
      if (Array.isArray(categoryOrder)) {
        const orderMap = new Map<string, number>();
        categoryOrder.forEach((id, i) => orderMap.set(id, i));
        serverCategories.forEach((cat) => {
          if (orderMap.has(cat.id)) cat.position = orderMap.get(cat.id)!;
        });
        serverCategories.sort((a, b) => a.position - b.position);
      }
      ctx.persistDedicatedState();
      io.emit('servers_updated', [ctx.buildDedicatedServerPayload()]);
    }
  );

  socket.on('dedicated_list_webhooks', () => {
    if (user.role !== 'admin') return;
    socket.emit('dedicated_webhooks_list', dedicatedWebhooks);
  });

  socket.on('dedicated_create_webhook', ({ channelId, name, avatar }: { channelId: string; name: string; avatar?: string }) => {
    if (user.role !== 'admin') return;
    const ch = serverChannels.find((c) => c.id === channelId && c.type !== 'voice' && c.type !== 'stage');
    const cleanName = String(name || '').trim().slice(0, 48);
    if (!ch || !cleanName || dedicatedWebhooks.length >= 25) return;
    const wh: DedicatedWebhook = {
      id: `dwh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channelId: ch.id,
      name: cleanName,
      avatar: avatar || '🔗',
      token: crypto.randomBytes(20).toString('base64url'),
      createdBy: user.username,
      createdAt: new Date().toISOString(),
    };
    dedicatedWebhooks.push(wh);
    ctx.persistDedicatedState();
    socket.emit('dedicated_webhooks_list', dedicatedWebhooks);
  });

  socket.on('dedicated_delete_webhook', ({ webhookId }: { webhookId: string }) => {
    if (user.role !== 'admin') return;
    const idx = dedicatedWebhooks.findIndex((w) => w.id === webhookId);
    if (idx === -1) return;
    dedicatedWebhooks.splice(idx, 1);
    ctx.persistDedicatedState();
    socket.emit('dedicated_webhooks_list', dedicatedWebhooks);
  });

  socket.on('dedicated_list_scheduled_messages', () => {
    if (user.role !== 'admin') return;
    socket.emit('dedicated_scheduled_messages_list', dedicatedScheduledMessages.filter((m) => m.status !== 'cancelled'));
  });

  socket.on(
    'dedicated_create_scheduled_message',
    ({
      channelId,
      content,
      scheduledFor,
      repeatIntervalMinutes,
    }: {
      channelId?: string;
      content?: string;
      scheduledFor?: string;
      repeatIntervalMinutes?: number;
    }) => {
      if (user.role !== 'admin') return;
      const ch = serverChannels.find((c) => c.id === channelId && c.type !== 'voice' && c.type !== 'stage');
      const cleanContent = String(content || '').trim().slice(0, 2000);
      const parsed = new Date(String(scheduledFor || ''));
      if (!ch || !cleanContent || !Number.isFinite(parsed.getTime())) return;
      const repeat = Number(repeatIntervalMinutes);
      const entry: DedicatedScheduledMessage = {
        id: `dsched-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        channelId: ch.id,
        authorUsername: user.username,
        authorAvatar: user.avatar || '⏰',
        content: cleanContent,
        scheduledFor: parsed.toISOString(),
        ...(Number.isFinite(repeat) && repeat >= 5 ? { repeatIntervalMinutes: Math.min(43_200, Math.floor(repeat)) } : {}),
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      dedicatedScheduledMessages.push(entry);
      ctx.persistDedicatedState();
      socket.emit('dedicated_scheduled_messages_list', dedicatedScheduledMessages.filter((m) => m.status !== 'cancelled'));
    }
  );

  socket.on('dedicated_delete_scheduled_message', ({ id }: { id: string }) => {
    if (user.role !== 'admin') return;
    const item = dedicatedScheduledMessages.find((m) => m.id === id);
    if (!item) return;
    item.status = 'cancelled';
    ctx.persistDedicatedState();
    socket.emit('dedicated_scheduled_messages_list', dedicatedScheduledMessages.filter((m) => m.status !== 'cancelled'));
  });
}
