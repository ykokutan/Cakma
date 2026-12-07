import crypto from 'node:crypto';
import type { BridgeDirection, BridgePlatform, Channel, ChannelBridge, Message, MessageAttachment, RegisteredAccount, Server, ServerPermission, User } from '../types.js';
import { validateExternalWebhookUrl } from '../utils/adminAuth.js';

export { registerChannelBridgeRoutes } from './channelBridgeRoutes.js';

export interface ChannelBridgeDeps {
  bridges: ChannelBridge[];
  servers: Server[];
  messages: Record<string, Message[]>;
  activeUsers: Map<string, User>;
  verifySessionTokenWithMeta: (token: string) => { username: string; iat: number } | null;
  getAccount: (usernameLower: string) => RegisteredAccount | undefined;
  sanitizeText: (input: string) => string;
  checkServerPermission: (user: User, server: Server, permission: ServerPermission, channel?: Channel) => boolean;
  saveBridges: (list: ChannelBridge[]) => void;
  saveChannelMessageUpsert: (channelId: string, channelMsgs: Message[], msg: Message) => void;
  emitToChannelAudience: (channelId: string, serverId: string, event: string, payload: unknown) => void;
  addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  onMessageCreated?: () => void;
  getPublicBaseUrl?: () => string;
}

export interface PublicChannelBridgeView {
  id: string;
  serverId: string;
  channelId: string;
  platform: BridgePlatform;
  name: string;
  enabled: boolean;
  direction: BridgeDirection;
  inboundPath: string;
  telegramChatId?: string;
  telegramMode?: 'polling' | 'webhook';
  hasTelegramBotToken: boolean;
  discordChannelId?: string;
  hasDiscordWebhook: boolean;
  hasDiscordBotToken: boolean;
  createdBy: string;
  createdAt: string;
  lastSyncAt?: string;
  lastError?: string;
}

export function toPublicBridgeView(b: ChannelBridge): PublicChannelBridgeView {
  return {
    id: b.id,
    serverId: b.serverId,
    channelId: b.channelId,
    platform: b.platform,
    name: b.name,
    enabled: b.enabled,
    direction: b.direction,
    inboundPath: `/api/bridges/${b.platform}/${encodeURIComponent(b.id)}/${encodeURIComponent(b.inboundSecret)}`,
    telegramChatId: b.telegramChatId || '',
    telegramMode: b.telegramMode || 'polling',
    hasTelegramBotToken: Boolean(b.telegramBotToken),
    discordChannelId: b.discordChannelId || '',
    hasDiscordWebhook: Boolean(b.discordWebhookUrl),
    hasDiscordBotToken: Boolean(b.discordBotToken),
    createdBy: b.createdBy,
    createdAt: b.createdAt,
    lastSyncAt: b.lastSyncAt,
    lastError: b.lastError,
  };
}

export function isEligibleBridgeChannel(channel?: Channel): boolean {
  if (!channel) return false;
  if (channel.id.startsWith('dm-') || channel.id.startsWith('gdm-')) return false;
  return channel.type === 'text' || channel.type === 'announcement';
}

export class ChannelBridgeService {
  private tgTimer: ReturnType<typeof setInterval> | null = null;
  private dcTimer: ReturnType<typeof setInterval> | null = null;
  private tgPollBusy = false;
  private dcPollBusy = false;
  // Prevents echo loops when a bridged inbound message triggers any local hook
  private readonly recentInboundHashes = new Map<string, number>();

  constructor(private readonly deps: ChannelBridgeDeps) {}

  start(): void {
    if (this.tgTimer || this.dcTimer) return;
    this.tgTimer = setInterval(() => {
      void this.pollTelegramUpdates();
    }, 6000);
    this.tgTimer.unref?.();

    this.dcTimer = setInterval(() => {
      void this.pollDiscordMessages();
    }, 8000);
    this.dcTimer.unref?.();
  }

  stop(): void {
    if (this.tgTimer) {
      clearInterval(this.tgTimer);
      this.tgTimer = null;
    }
    if (this.dcTimer) {
      clearInterval(this.dcTimer);
      this.dcTimer = null;
    }
  }

  private rememberInboundContent(channelId: string, content: string): void {
    const now = Date.now();
    for (const [k, ts] of this.recentInboundHashes.entries()) {
      if (now - ts > 15_000) this.recentInboundHashes.delete(k);
    }
    const hash = crypto.createHash('sha1').update(`${channelId}:${content.trim()}`).digest('hex');
    this.recentInboundHashes.set(hash, now);
  }

  shouldForwardOutboundMessage(msg: Message): boolean {
    if (!msg || !msg.channelId) return false;
    if (msg.attachments?.some((a) => Boolean(a.e2ee || a.groupE2ee))) return false;
    const authorId = String(msg.author?.id || '');
    if (
      authorId.startsWith('bridge-') ||
      authorId.startsWith('webhook-') ||
      authorId.startsWith('system-')
    ) {
      return false;
    }
    const content = String(msg.content || '').trim();
    if (!content && (!Array.isArray(msg.attachments) || msg.attachments.length === 0)) {
      return false;
    }
    if (content.startsWith('[[CAKMA_')) return false;
    if (msg.channelId.startsWith('dm-') || msg.channelId.startsWith('gdm-')) return false;

    const hash = crypto.createHash('sha1').update(`${msg.channelId}:${content}`).digest('hex');
    const seenAt = this.recentInboundHashes.get(hash);
    if (seenAt && Date.now() - seenAt < 15_000) {
      return false;
    }
    return true;
  }

  deliverInboundMessage(
    bridge: ChannelBridge,
    senderName: string,
    rawText: string,
    sourceLabel: string,
    attachments: MessageAttachment[] = []
  ): Message | null {
    const srv = this.deps.servers.find((s) => s.id === bridge.serverId);
    const ch = srv?.channels.find((c) => c.id === bridge.channelId);
    if (!srv || !isEligibleBridgeChannel(ch)) return null;

    const cleanSender = this.deps.sanitizeText(String(senderName || sourceLabel)).trim().slice(0, 32) || sourceLabel;
    const cleanText = this.deps.sanitizeText(String(rawText || '')).trim().slice(0, 2000);
    const cleanAttachments = (attachments || [])
      .filter((a) => a && typeof a.url === 'string' && /^https?:\/\//i.test(a.url))
      .slice(0, 6)
      .map((a, idx) => ({
        id: String(a.id || `br-att-${Date.now()}-${idx}`).slice(0, 64),
        name: this.deps.sanitizeText(String(a.name || `dosya-${idx + 1}`)).slice(0, 120),
        size: Number.isFinite(a.size) ? Math.max(0, Math.round(a.size)) : 0,
        type: String(a.type || 'application/octet-stream').slice(0, 100),
        url: a.url.slice(0, 1024),
      }));

    if (!cleanText && cleanAttachments.length === 0) return null;

    const tag = bridge.platform === 'telegram' ? 'TG' : 'DC';
    const avatar = bridge.platform === 'telegram' ? '✈️' : '🎮';
    const msg: Message = {
      id: `msg-bridge-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      serverId: srv.id,
      channelId: ch!.id,
      author: {
        id: `bridge-${bridge.platform}-${bridge.id}`,
        username: `${cleanSender} [${tag}]`,
        avatar,
      },
      content: cleanText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      reactions: {},
      ...(cleanAttachments.length > 0 ? { attachments: cleanAttachments } : {}),
    };

    const hashSeed = cleanText || cleanAttachments.map((a) => a.url).join('|');
    this.rememberInboundContent(ch!.id, hashSeed);
    if (!this.deps.messages[ch!.id]) this.deps.messages[ch!.id] = [];
    this.deps.messages[ch!.id].push(msg);
    if (this.deps.messages[ch!.id].length > 500) {
      this.deps.messages[ch!.id] = this.deps.messages[ch!.id].slice(-500);
    }
    this.deps.saveChannelMessageUpsert(ch!.id, this.deps.messages[ch!.id], msg);
    this.deps.emitToChannelAudience(ch!.id, srv.id, 'new_message', msg);
    this.deps.onMessageCreated?.();
    bridge.lastSyncAt = new Date().toISOString();
    bridge.lastError = '';
    this.deps.saveBridges(this.deps.bridges);
    return msg;
  }

  private resolveOutboundAttachments(items: Array<MessageAttachment | string>): {
    lines: string[];
    imageEmbeds: Array<{ title: string; image: { url: string } }>;
  } {
    const base = String(this.deps.getPublicBaseUrl?.() || '').trim().replace(/\/+$/, '');
    const lines: string[] = [];
    const imageEmbeds: Array<{ title: string; image: { url: string } }> = [];

    for (const item of items || []) {
      if (typeof item === 'string') {
        const clean = item.trim();
        if (clean) lines.push(`📎 ${clean}`);
        continue;
      }
      if (!item || !item.name) continue;
      let publicUrl = '';
      if (typeof item.url === 'string') {
        if (/^https?:\/\//i.test(item.url)) {
          publicUrl = item.url;
        } else if (item.url.startsWith('/uploads/') && base && /^https?:\/\//i.test(base)) {
          publicUrl = `${base}${item.url}`;
        }
      }
      const sizeKb = Math.max(1, Math.round((Number(item.size) || 0) / 1024));
      if (publicUrl) {
        if ((item.type || '').startsWith('image/') && imageEmbeds.length < 4) {
          imageEmbeds.push({ title: item.name.slice(0, 100), image: { url: publicUrl } });
        }
        lines.push(`📎 ${item.name} (${sizeKb} KB): ${publicUrl}`);
      } else {
        lines.push(`📎 ${item.name} (${sizeKb} KB)`);
      }
    }
    return { lines, imageEmbeds };
  }

  async sendOutboundToBridge(
    bridge: ChannelBridge,
    channelName: string,
    authorName: string,
    text: string,
    attachmentsOrNames: Array<MessageAttachment | string> = []
  ): Promise<{ ok: boolean; error?: string }> {
    const { lines, imageEmbeds } = this.resolveOutboundAttachments(attachmentsOrNames);
    const suffix = lines.length > 0 ? `\n${lines.join('\n')}` : '';
    const formatted = `[#${channelName}] ${authorName}: ${text}${suffix}`.trim().slice(0, 1950);

    try {
      if (bridge.platform === 'telegram') {
        const token = String(bridge.telegramBotToken || '').trim();
        const chatId = String(bridge.telegramChatId || '').trim();
        if (!token || !chatId) {
          return { ok: false, error: 'Telegram Bot Token veya Chat ID eksik.' };
        }
        const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            chat_id: chatId,
            text: formatted,
            disable_web_page_preview: false,
          }),
        });
        const data = (await resp.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
        if (!resp.ok || !data?.ok) {
          const errMsg = data?.description || `Telegram HTTP ${resp.status}`;
          bridge.lastError = errMsg;
          this.deps.saveBridges(this.deps.bridges);
          return { ok: false, error: errMsg };
        }
        bridge.lastSyncAt = new Date().toISOString();
        bridge.lastError = '';
        this.deps.saveBridges(this.deps.bridges);
        return { ok: true };
      }

      // Discord Outbound (Webhook preferred, or Bot REST API)
      if (bridge.discordWebhookUrl) {
        const check = await validateExternalWebhookUrl(bridge.discordWebhookUrl);
        if (!check.ok || !check.normalizedUrl) {
          bridge.lastError = check.error || 'Discord Webhook URL geçersiz.';
          this.deps.saveBridges(this.deps.bridges);
          return { ok: false, error: bridge.lastError };
        }
        const discordContent = `${text}${suffix}`.trim().slice(0, 1950);
        const resp = await fetch(check.normalizedUrl, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            username: `${authorName} (#${channelName})`.slice(0, 80),
            content: discordContent || (imageEmbeds.length > 0 ? '' : '(Ek)'),
            ...(imageEmbeds.length > 0 ? { embeds: imageEmbeds } : {}),
            allowed_mentions: { parse: [] },
          }),
        });
        if (!resp.ok) {
          const errMsg = `Discord Webhook HTTP ${resp.status}`;
          bridge.lastError = errMsg;
          this.deps.saveBridges(this.deps.bridges);
          return { ok: false, error: errMsg };
        }
        bridge.lastSyncAt = new Date().toISOString();
        bridge.lastError = '';
        this.deps.saveBridges(this.deps.bridges);
        return { ok: true };
      }

      if (bridge.discordBotToken && bridge.discordChannelId) {
        const resp = await fetch(
          `https://discord.com/api/v10/channels/${encodeURIComponent(bridge.discordChannelId)}/messages`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bot ${bridge.discordBotToken.trim()}`,
            },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              content: formatted,
              ...(imageEmbeds.length > 0 ? { embeds: imageEmbeds } : {}),
              allowed_mentions: { parse: [] },
            }),
          }
        );
        if (!resp.ok) {
          const errMsg = `Discord Bot API HTTP ${resp.status}`;
          bridge.lastError = errMsg;
          this.deps.saveBridges(this.deps.bridges);
          return { ok: false, error: errMsg };
        }
        bridge.lastSyncAt = new Date().toISOString();
        bridge.lastError = '';
        this.deps.saveBridges(this.deps.bridges);
        return { ok: true };
      }

      return { ok: false, error: 'Discord Webhook URL veya Bot Token + Kanal ID eksik.' };
    } catch (err: unknown) {
      bridge.lastError = err instanceof Error ? err.message : 'Köprü gönderim hatası';
      this.deps.saveBridges(this.deps.bridges);
      return { ok: false, error: bridge.lastError };
    }
  }

  async forwardMessageToBridges(server: Server, message: Message): Promise<void> {
    if (!this.shouldForwardOutboundMessage(message)) return;
    const ch = server.channels.find((c) => c.id === message.channelId);
    if (!isEligibleBridgeChannel(ch)) return;

    const matching = this.deps.bridges.filter(
      (b) =>
        b.enabled &&
        b.serverId === server.id &&
        b.channelId === message.channelId &&
        (b.direction === 'both' || b.direction === 'outbound')
    );
    if (matching.length === 0) return;

    const attachments = Array.isArray(message.attachments) ? message.attachments : [];

    await Promise.all(
      matching.map((b) =>
        this.sendOutboundToBridge(b, ch!.name, message.author.username, message.content || '', attachments)
      )
    );
  }

  private extractTelegramSafeText(m: {
    text?: string;
    caption?: string;
    content?: string;
    photo?: unknown[];
    video?: { file_name?: string };
    voice?: unknown;
    audio?: unknown;
    document?: { file_name?: string };
    sticker?: { emoji?: string };
  }): string {
    const baseText = String(m?.text || m?.caption || m?.content || '').trim();
    const tags: string[] = [];
    if (Array.isArray(m?.photo) && m.photo.length > 0) tags.push('[📷 Telegram Fotoğraf]');
    if (m?.video) tags.push(`[🎬 Telegram Video${m.video.file_name ? `: ${m.video.file_name}` : ''}]`);
    if (m?.voice || m?.audio) tags.push('[🎙️ Telegram Sesli Mesaj]');
    if (m?.document) tags.push(`[📎 ${m.document.file_name || 'Telegram Belgesi'}]`);
    if (m?.sticker?.emoji) tags.push(`[Sticker ${m.sticker.emoji}]`);
    return [baseText, ...tags].filter(Boolean).join('\n').trim();
  }

  private extractDiscordInboundAttachments(rawList: unknown): MessageAttachment[] {
    if (!Array.isArray(rawList)) return [];
    const out: MessageAttachment[] = [];
    for (let i = 0; i < rawList.length && out.length < 6; i++) {
      const att = rawList[i] as {
        id?: unknown;
        url?: unknown;
        filename?: unknown;
        name?: unknown;
        size?: unknown;
        content_type?: unknown;
        type?: unknown;
      } | null;
      if (!att || typeof att.url !== 'string' || !/^https?:\/\//i.test(att.url)) continue;
      out.push({
        id: String(att.id || `dc-att-${Date.now()}-${i}`).slice(0, 64),
        name: String(att.filename || att.name || `dosya-${i + 1}`).slice(0, 120),
        size: typeof att.size === 'number' && Number.isFinite(att.size) ? Math.max(0, Math.round(att.size)) : 0,
        type: String(att.content_type || att.type || 'application/octet-stream').slice(0, 100),
        url: att.url.slice(0, 1024),
      });
    }
    return out;
  }

  private async pollTelegramUpdates(): Promise<void> {
    if (this.tgPollBusy) return;
    const activeTg = this.deps.bridges.filter(
      (b) =>
        b.enabled &&
        b.platform === 'telegram' &&
        (b.direction === 'both' || b.direction === 'inbound') &&
        b.telegramMode !== 'webhook' &&
        b.telegramBotToken &&
        b.telegramChatId
    );
    if (activeTg.length === 0) return;

    this.tgPollBusy = true;
    try {
      for (const b of activeTg) {
        try {
          const offset = typeof b.lastTelegramUpdateId === 'number' ? b.lastTelegramUpdateId + 1 : undefined;
          const url =
            `https://api.telegram.org/bot${encodeURIComponent(b.telegramBotToken!)}/getUpdates?limit=20&timeout=0` +
            (offset !== undefined ? `&offset=${offset}` : '');
          const resp = await fetch(url, { signal: AbortSignal.timeout(7000) });
          interface TgMsg {
            from?: { is_bot?: boolean; username?: string; first_name?: string; last_name?: string };
            chat?: { id?: string | number; title?: string };
            text?: string;
            caption?: string;
            content?: string;
            photo?: unknown[];
            video?: { file_name?: string };
            voice?: unknown;
            audio?: unknown;
            document?: { file_name?: string };
            sticker?: { emoji?: string };
          }
          const data = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            result?: Array<{ update_id?: number; message?: TgMsg; channel_post?: TgMsg }>;
          } | null;
          if (!resp.ok || !data?.ok || !Array.isArray(data.result)) continue;

          let maxId = b.lastTelegramUpdateId || 0;
          let changed = false;
          for (const upd of data.result) {
            if (typeof upd.update_id === 'number' && upd.update_id > maxId) {
              maxId = upd.update_id;
              changed = true;
            }
            const m = upd.message || upd.channel_post;
            if (!m) continue;
            if (m.from?.is_bot) continue;
            const chatIdStr = String(m.chat?.id ?? '');
            if (chatIdStr !== String(b.telegramChatId).trim()) continue;
            const text = this.extractTelegramSafeText(m);
            if (!text) continue;
            const senderName =
              m.from?.username ||
              [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') ||
              m.chat?.title ||
              'Telegram';
            this.deliverInboundMessage(b, senderName, text, 'Telegram');
          }
          if (changed) {
            b.lastTelegramUpdateId = maxId;
            this.deps.saveBridges(this.deps.bridges);
          }
        } catch (err: unknown) {
          b.lastError = err instanceof Error ? err.message : 'Telegram polling hatası';
        }
      }
    } finally {
      this.tgPollBusy = false;
    }
  }

  private async pollDiscordMessages(): Promise<void> {
    if (this.dcPollBusy) return;
    const activeDc = this.deps.bridges.filter(
      (b) =>
        b.enabled &&
        b.platform === 'discord' &&
        (b.direction === 'both' || b.direction === 'inbound') &&
        b.discordBotToken &&
        b.discordChannelId
    );
    if (activeDc.length === 0) return;

    this.dcPollBusy = true;
    try {
      for (const b of activeDc) {
        try {
          const isInitialSeed = !b.lastDiscordMessageId;
          const qs = isInitialSeed
            ? '?limit=1'
            : `?after=${encodeURIComponent(b.lastDiscordMessageId!)}&limit=20`;
          const resp = await fetch(
            `https://discord.com/api/v10/channels/${encodeURIComponent(b.discordChannelId!)}/messages${qs}`,
            {
              headers: { Authorization: `Bot ${b.discordBotToken!.trim()}` },
              signal: AbortSignal.timeout(7000),
            }
          );
          if (!resp.ok) continue;
          interface DiscordApiMsg {
            id: string;
            content?: string;
            webhook_id?: string;
            author?: { bot?: boolean; global_name?: string; username?: string };
            attachments?: unknown[];
          }
          const list = (await resp.json().catch(() => null)) as DiscordApiMsg[] | null;
          if (!Array.isArray(list) || list.length === 0) continue;

          const ordered = [...list].reverse();
          b.lastDiscordMessageId = String(ordered[ordered.length - 1].id);
          if (isInitialSeed) {
            this.deps.saveBridges(this.deps.bridges);
            continue;
          }

          for (const m of ordered) {
            if (m.author?.bot || m.webhook_id) continue;
            const baseText = typeof m.content === 'string' ? m.content.trim() : '';
            const attachments = this.extractDiscordInboundAttachments(m.attachments);
            if (!baseText && attachments.length === 0) continue;
            const sender = m.author?.global_name || m.author?.username || 'Discord';
            this.deliverInboundMessage(b, sender, baseText, 'Discord', attachments);
          }
        } catch (err: unknown) {
          b.lastError = err instanceof Error ? err.message : 'Discord polling hatası';
        }
      }
    } finally {
      this.dcPollBusy = false;
    }
  }
}
