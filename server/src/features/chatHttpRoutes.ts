import express, { type Express, type Request, type RequestHandler, type Response } from 'express';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { GroupDmRoom, Message, RegisteredAccount, Server, ServerPermission, User } from '../types.js';
import type { SystemConfig } from '../storage.js';
import { canUserAccessChannel, findServerByChannelId } from '../utils/channelAccess.js';
import { resolveChannelPermissions } from '../utils/channelPermissions.js';
import { isServerOwner } from '../utils/serverIdentity.js';
import { evaluateMemberScreeningGate } from '../utils/chatPrivacyAndScreening.js';
import { quickReplyBodySchema, transcriptSaveBodySchema, validateBody } from '../validation/index.js';

export interface QuickReplyRouteDeps {
  requireAuth: RequestHandler;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  servers: Server[];
  messages: Record<string, Message[]>;
  groupDms?: GroupDmRoom[];
  getSystemConfig: () => SystemConfig;
  sanitizeText: (input: string) => string;
  isMessageFlooding: (userId: string) => boolean;
  checkServerPermission: (user: User, server: Server, permission: ServerPermission) => boolean;
  saveChannelMessageUpsert: (channelId: string, channelMessages: Message[], msg: Message) => void;
  emitToChannelAudience: (channelId: string, serverId: string | undefined, event: string, payload: unknown) => void;
  onMessageCreated?: () => void;
}

export function registerQuickReplyRoute(app: Express, deps: QuickReplyRouteDeps): void {
  const {
    requireAuth,
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    groupDms,
    getSystemConfig,
    sanitizeText,
    isMessageFlooding,
    checkServerPermission,
    saveChannelMessageUpsert,
    emitToChannelAudience,
    onMessageCreated,
  } = deps;

  app.post('/api/chat/quick-reply', requireAuth, express.json({ limit: '64kb' }), validateBody(quickReplyBodySchema), (req: Request, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    const acc = registeredAccounts.get(authUser.username.toLowerCase());
    const activeUser = Array.from(activeUsers.values()).find((u) => u.username.toLowerCase() === authUser.username.toLowerCase());
    const sender: User = activeUser || {
      id: acc?.id || `rest-${authUser.username.toLowerCase()}`,
      accountId: acc?.id,
      username: acc?.username || authUser.username,
      avatar: acc?.avatar || '',
      status: 'online',
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
      role: acc?.role || authUser.role,
    };

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const targetId = String(body.targetId || body.channelId || '').trim();
    const targetType = String(body.targetType || '').trim();
    const bodyServerId = typeof body.serverId === 'string' ? body.serverId.trim() : '';
    const rawContent = sanitizeText(String(body.content || '')).trim();
    if (!targetId || !rawContent) return res.status(400).json({ ok: false, error: 'Hedef kanal ve mesaj metni gerekli.' });

    const systemConfig = getSystemConfig();
    const maxLen = Math.min(2000, systemConfig.maxMessageLength || 2000);
    if (sender.role !== 'admin' && rawContent.length > maxLen) {
      return res.status(400).json({ ok: false, error: `Mesaj ${maxLen} karakteri aşamaz.` });
    }
    if (!canUserAccessChannel(sender, targetId, servers, bodyServerId || undefined, messages[targetId], groupDms)) {
      return res.status(403).json({ ok: false, error: 'Bu kanala yanıt gönderme yetkiniz yok.' });
    }

    const targetSrv = findServerByChannelId(servers, targetId, bodyServerId || undefined);
    const targetChannel = targetSrv?.channels.find((c) => c.id === targetId);
    if (targetSrv && targetChannel) {
      const chPerms = resolveChannelPermissions(sender, targetSrv, targetChannel);
      if (!chPerms.send_messages) return res.status(403).json({ ok: false, error: 'Bu kanala mesaj gönderme yetkiniz yok.' });
      if (targetChannel.type === 'announcement' && !checkServerPermission(sender, targetSrv, 'manage_channels')) {
        return res.status(403).json({ ok: false, error: 'Duyuru kanalında yetkiniz yok.' });
      }
    }

    const timeoutUntil = targetSrv?.timeouts?.[sender.username.toLowerCase()];
    if (timeoutUntil && timeoutUntil > Date.now()) return res.status(403).json({ ok: false, error: 'Bu sunucuda susturulmuş durumdasınız.' });

    if (targetSrv) {
      const senderLower = sender.username.toLowerCase();
      const member = targetSrv.members?.find((m) => m.username.toLowerCase() === senderLower);
      const screening = evaluateMemberScreeningGate({
        isOwnerOrAdmin: sender.role === 'admin' || isServerOwner(sender, targetSrv) || checkServerPermission(sender, targetSrv, 'manage_server'),
        onboarding: targetSrv.onboarding,
        memberJoinedAtIso: member?.joinedAt,
        rulesAccepted: Boolean(member?.rulesAcceptedAt),
        accountCreatedAtIso: acc?.createdAt,
        content: rawContent,
      });
      if (!screening.allowed) return res.status(403).json({ ok: false, error: screening.reason || 'Sunucu kuralları onaylanmalı.' });
    }

    if (targetSrv?.autoModEnabled && sender.role !== 'admin') {
      if (targetSrv.autoModConfig?.blockLinks && /(https?:\/\/|discord\.gg\/|www\.)/i.test(rawContent)) {
        return res.status(400).json({ ok: false, error: 'Bağlantı paylaşımı engellendi.' });
      }
      const bannedWords = targetSrv.autoModConfig?.bannedWords || ['amk', 'aq', 'orospu', 'piç', 'sik'];
      const lowerRaw = rawContent.toLowerCase();
      if (bannedWords.some((w) => w && lowerRaw.includes(w.toLowerCase()))) {
        return res.status(400).json({ ok: false, error: 'Mesaj yasaklı kelime içeriyor.' });
      }
    }

    if (isMessageFlooding(sender.id)) return res.status(429).json({ ok: false, error: 'Çok hızlı yanıt gönderiyorsunuz.' });

    const resolvedServerId =
      targetSrv?.id ||
      (targetType === 'dm' || targetType === 'group_dm' || targetId.startsWith('dm-') || targetId.startsWith('gdm-')
        ? 'direct-messages'
        : bodyServerId || 'direct-messages');

    const newMessage: Message = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      serverId: resolvedServerId,
      channelId: targetId,
      author: { id: sender.id, username: sender.username, avatar: sender.avatar },
      content: rawContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      attachments: [],
      reactions: {},
      isPinned: false,
    };

    if (!messages[targetId]) messages[targetId] = [];
    messages[targetId].push(newMessage);
    saveChannelMessageUpsert(targetId, messages[targetId], newMessage);
    onMessageCreated?.();
    emitToChannelAudience(targetId, resolvedServerId, 'new_message', newMessage);
    return res.json({ ok: true, message: newMessage });
  });
}

export interface VoiceTranscriptRouteDeps {
  requireAuth: express.RequestHandler;
  activeUsers: Map<string, User>;
  registeredAccounts: Map<string, RegisteredAccount>;
  servers: Server[];
  messages: Record<string, Message[]>;
  groupDms?: GroupDmRoom[];
  sanitizeText: (input: string) => string;
  saveChannelMessageUpsert: (channelId: string, channelList: Message[], upsertedMessage: Message) => void;
  emitToChannelAudience: (channelId: string, serverId: string, event: string, payload: unknown) => void;
}

export function registerVoiceTranscriptRoute(app: Express, deps: VoiceTranscriptRouteDeps): void {
  const { requireAuth, activeUsers, registeredAccounts, servers, messages, groupDms, sanitizeText, saveChannelMessageUpsert, emitToChannelAudience } = deps;

  app.post('/api/messages/:channelId/:messageId/transcript', requireAuth, express.json({ limit: '32kb' }), validateBody(transcriptSaveBodySchema), (req: Request, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    const channelId = String(req.params.channelId || '').trim();
    const messageId = String(req.params.messageId || '').trim();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawTranscript = sanitizeText(String(body.transcript || '')).replace(/\s+/g, ' ').trim().slice(0, 4000);
    if (!channelId || !messageId || !rawTranscript) {
      return res.status(400).json({ ok: false, error: 'Geçerli kanal, mesaj ve transkript metni gerekli.' });
    }

    const acc = registeredAccounts.get(authUser.username.toLowerCase());
    const activeUser = Array.from(activeUsers.values()).find((u) => u.username.toLowerCase() === authUser.username.toLowerCase());
    const requester: User = activeUser || {
      id: acc?.id || `rest-${authUser.username.toLowerCase()}`,
      accountId: acc?.id,
      username: acc?.username || authUser.username,
      avatar: acc?.avatar || '',
      status: 'online',
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
      role: acc?.role || authUser.role,
    };

    if (!canUserAccessChannel(requester, channelId, servers, undefined, messages[channelId], groupDms)) {
      return res.status(403).json({ ok: false, error: 'Bu kanala erişim yetkiniz yok.' });
    }
    const list = messages[channelId];
    if (!Array.isArray(list)) return res.status(404).json({ ok: false, error: 'Kanal mesajları bulunamadı.' });
    const targetMsg = list.find((m) => m.id === messageId);
    if (!targetMsg) return res.status(404).json({ ok: false, error: 'Mesaj bulunamadı.' });

    targetMsg.transcript = rawTranscript;
    saveChannelMessageUpsert(channelId, list, targetMsg);
    emitToChannelAudience(channelId, targetMsg.serverId || 'direct-messages', 'message_transcript_updated', {
      channelId,
      messageId: targetMsg.id,
      transcript: rawTranscript,
    });
    return res.json({ ok: true, transcript: rawTranscript });
  });
}
