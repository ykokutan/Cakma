import crypto from 'crypto';
import type { Socket } from 'socket.io';
import type {
  ForumPostMeta,
  ForwardedFromMeta,
  Message,
  MessageAttachment,
  PollData,
  User,
} from '../types.js';
import {
  canUserAccessChannel,
  findServerByChannelId,
  parseDmChannelParticipants,
} from '../utils/channelAccess.js';
import { resolveChannelPermissions } from '../utils/channelPermissions.js';
import { isServerOwner, resolveServerLevelRecord } from '../utils/serverIdentity.js';
import { validatePayload } from '../utils/socketGuard.js';
import { clampTtlSeconds, evaluateMemberScreeningGate } from '../utils/chatPrivacyAndScreening.js';
import type { ChatMessageHandlerDeps } from './chatMessageHandlers.js';

interface RawPollInput {
  question?: unknown;
  options?: unknown;
  closesAt?: unknown;
  allowMultiple?: unknown;
  isAnonymous?: unknown;
}

function sanitizePollPayload(poll: unknown, sanitizeText: (s: string) => string): PollData | undefined {
  if (!poll || typeof poll !== 'object') return undefined;
  const p = poll as RawPollInput;
  if (typeof p.question !== 'string') return undefined;
  const q = sanitizeText(p.question).trim().slice(0, 200);
  const opts = Array.isArray(p.options)
    ? p.options
        .filter((o): o is { id?: unknown; text: string } => Boolean(o && typeof o === 'object' && typeof (o as { text?: unknown }).text === 'string'))
        .map((o, idx) => ({
          id: typeof o.id === 'string' && o.id.trim() ? o.id.trim().slice(0, 64) : `opt-${idx + 1}-${Date.now()}`,
          text: sanitizeText(o.text).trim().slice(0, 120),
          votes: [] as string[],
        }))
        .filter((o) => Boolean(o.text))
        .slice(0, 10)
    : [];
  if (!q || opts.length < 2) return undefined;
  let closesAt: string | undefined;
  if (typeof p.closesAt === 'string' && p.closesAt.trim()) {
    const parsedMs = Date.parse(p.closesAt);
    if (Number.isFinite(parsedMs) && parsedMs > Date.now()) closesAt = new Date(parsedMs).toISOString();
  }
  return {
    question: q,
    options: opts,
    closed: false,
    totalVotes: 0,
    ...(p.allowMultiple ? { allowMultiple: true } : {}),
    ...(p.isAnonymous ? { isAnonymous: true } : {}),
    ...(closesAt ? { closesAt } : {}),
  };
}

function scheduleBotAndSlashReplies(
  deps: ChatMessageHandlerDeps,
  sender: User,
  serverId: string,
  channelId: string,
  textContent: string
): void {
  const { messages, serverLevels, generateAIResponse, saveChannelMessageUpsert, emitToChannelAudience } = deps;
  const emitBotMsg = (author: { id: string; username: string; avatar: string }, content: string, delayMs: number) => {
    setTimeout(() => {
      const botMessage: Message = {
        id: `msg-cmd-${Date.now()}`,
        serverId,
        channelId,
        author,
        content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
        isPinned: false,
      };
      if (!messages[channelId]) messages[channelId] = [];
      messages[channelId].push(botMessage);
      saveChannelMessageUpsert(channelId, messages[channelId], botMessage);
      emitToChannelAudience(channelId, serverId, 'new_message', botMessage);
    }, delayMs);
  };

  const lowerContent = textContent.toLowerCase();
  if (lowerContent.includes('@ai') || lowerContent.includes('@bot') || lowerContent.startsWith('/ai ')) {
    setTimeout(() => {
      const cleanPrompt = textContent.replace(/@ai|@bot|\/ai/gi, '').trim() || 'merhaba';
      const aiMessage: Message = {
        id: `msg-ai-${Date.now()}`,
        serverId,
        channelId,
        author: { id: 'bot-gemini-ai', username: 'Gemini AI Asistan 🤖', avatar: '✨' },
        content: generateAIResponse(cleanPrompt, sender.username),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
        isPinned: false,
      };
      if (!messages[channelId]) messages[channelId] = [];
      messages[channelId].push(aiMessage);
      saveChannelMessageUpsert(channelId, messages[channelId], aiMessage);
      emitToChannelAudience(channelId, serverId, 'new_message', aiMessage);
    }, 600);
  }

  if (lowerContent === '/zar' || lowerContent === '/roll') {
    const rollNum = Math.floor(Math.random() * 6) + 1;
    emitBotMsg({ id: 'bot-game', username: 'Oyun Botu 🎲', avatar: '🎲' }, `🎲 **@${sender.username}** zar attı: **${rollNum}** (1-6)`, 300);
  } else if (lowerContent === '/yazitura' || lowerContent === '/coinflip' || lowerContent === '/yazi-tura') {
    const result = Math.random() > 0.5 ? 'YAZI 🪙' : 'TURA 🦅';
    emitBotMsg({ id: 'bot-game', username: 'Oyun Botu 🎲', avatar: '🪙' }, `🪙 **@${sender.username}** madeni para attı: **${result}**`, 300);
  } else if (lowerContent.startsWith('/8ball')) {
    const answers = [
      'Kesinlikle evet! ✨',
      'Gözlerim evet diyor. 🎱',
      'Şüphesiz öyle. 👍',
      'Büyük ihtimalle. 🔮',
      'Şu an kestiremiyorum, sonra tekrar sor. ⏳',
      'Buna şimdi odaklanmasan iyi olur. 🤔',
      'Pek olası görünmüyor. ❌',
      'Cevabım hayır. 🛑',
      'Yıldızlar bugün seninle değil! 🌌',
    ];
    const ans = answers[Math.floor(Math.random() * answers.length)];
    const qText = textContent.replace(/\/8ball/gi, '').trim() || 'Geleceğim nasıl?';
    emitBotMsg({ id: 'bot-game', username: 'Sihirli 8-Ball 🎱', avatar: '🎱' }, `🎱 **Soru:** "${qText}"\n🔮 **Cevap:** ${ans}`, 300);
  } else if (lowerContent === '/rank' || lowerContent === '/seviye') {
    setTimeout(() => {
      if (!serverLevels[serverId]) serverLevels[serverId] = {};
      const mData = resolveServerLevelRecord(serverLevels[serverId], sender).record;
      const content = `🏆 **@${sender.username}** Sunucu İstatistikleri:\n⭐ **Seviye:** ${mData.level} | ⚡ **XP:** ${mData.xp}\n💬 **Toplam Mesaj:** ${mData.messageCount} | 🎙️ **Ses Odası Süresi:** ${mData.voiceMinutes} dakika`;
      const msg: Message = {
        id: `msg-cmd-${Date.now()}`,
        serverId,
        channelId,
        author: { id: 'bot-rank', username: 'Seviye Botu 🏆', avatar: '⭐' },
        content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
        isPinned: false,
      };
      if (!messages[channelId]) messages[channelId] = [];
      messages[channelId].push(msg);
      saveChannelMessageUpsert(channelId, messages[channelId], msg);
      emitToChannelAudience(channelId, serverId, 'new_message', msg);
    }, 300);
  } else if (lowerContent === '/liderlik' || lowerContent === '/top') {
    setTimeout(() => {
      const sorted = Object.values(serverLevels[serverId] || {}).sort((a, b) => b.xp - a.xp).slice(0, 5);
      let leaderText = '🏆 **Sunucu Liderlik Tablosu (En Aktif Üyeler):**\n';
      if (sorted.length === 0) leaderText += 'Henüz yeterli XP kaydı bulunmuyor!';
      else {
        sorted.forEach((m, idx) => {
          const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '🔹';
          leaderText += `${medal} **${idx + 1}. ${m.username}** — Seviye ${m.level} (${m.xp} XP | ${m.messageCount} mesaj)\n`;
        });
      }
      const msg: Message = {
        id: `msg-cmd-${Date.now()}`,
        serverId,
        channelId,
        author: { id: 'bot-rank', username: 'Liderlik Botu 👑', avatar: '🥇' },
        content: leaderText.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        reactions: {},
        isPinned: false,
      };
      if (!messages[channelId]) messages[channelId] = [];
      messages[channelId].push(msg);
      saveChannelMessageUpsert(channelId, messages[channelId], msg);
      emitToChannelAudience(channelId, serverId, 'new_message', msg);
    }, 300);
  }
}

export function registerChatSendAndForwardHandlers(
  socket: Socket,
  deps: ChatMessageHandlerDeps,
  resolveMsg: (channelId: string, messageId: string) => Message | undefined
): void {
  const {
    activeUsers,
    registeredAccounts,
    servers,
    messages,
    groupDms,
    onMessageCreated,
    socketEventLimiter,
    getSystemConfig,
    sanitizeText,
    isMessageFlooding,
    hasDangerousAttachment,
    checkServerPermission,
    addMemberXP,
    saveAccounts,
    saveChannelMessageUpsert,
    emitToChannelAudience,
    emitToRelevantUsers,
    sendWebPushToUsername,
    addAuditLog,
    onBeforeMessageBroadcast,
    onAfterMessageBroadcast,
  } = deps;

  socket.on('send_message', (rawPayload: unknown) => {
    const sender = activeUsers.get(socket.id);
    if (!sender || !rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return;
    if (sender.role !== 'admin' && !socketEventLimiter.allow(socket.id, 'send_message', 20, 10_000)) {
      return socket.emit('chat_flood_error', { message: 'Çok hızlı mesaj gönderiyorsunuz. Lütfen bir saniye bekleyin.' });
    }
    const { serverId, channelId, content, attachments, poll, replyTo, forumPost, forwardedFrom, ttlSeconds } = rawPayload as {
      serverId: string;
      channelId: string;
      content?: string;
      attachments?: MessageAttachment[];
      poll?: unknown;
      replyTo?: { id: string; username: string; content: string };
      forumPost?: ForumPostMeta;
      forwardedFrom?: ForwardedFromMeta;
      ttlSeconds?: number;
    };
    if (typeof channelId !== 'string' || !channelId.trim()) return;
    const rawContent = typeof content === 'string' ? content.trim() : '';
    if (!rawContent && (!Array.isArray(attachments) || attachments.length === 0) && !poll) return;

    if (!canUserAccessChannel(sender, channelId, servers, serverId, messages[channelId], groupDms)) {
      return socket.emit('server_action_error', { message: 'Bu kanala mesaj gönderme yetkiniz yok.' });
    }

    const systemConfig = getSystemConfig();
    const targetSrv = findServerByChannelId(servers, channelId, serverId);
    const targetChannel = targetSrv?.channels.find((c) => c.id === channelId);

    if (targetSrv && targetChannel) {
      const chPerms = resolveChannelPermissions(sender, targetSrv, targetChannel);
      if (!chPerms.send_messages) return socket.emit('server_action_error', { message: 'Bu kanala mesaj gönderme yetkiniz yok.' });
      if (Array.isArray(attachments) && attachments.length > 0 && !chPerms.attach_files) {
        return socket.emit('server_action_error', { message: 'Bu kanala dosya ekleme yetkiniz yok.' });
      }
    }
    if (targetChannel?.type === 'announcement' && targetSrv && !checkServerPermission(sender, targetSrv, 'manage_channels')) {
      return socket.emit('server_action_error', { message: 'Bu duyuru kanalında yalnızca yetkililer paylaşım yapabilir.' });
    }

    const timeoutUntil = targetSrv?.timeouts?.[sender.username.toLowerCase()];
    if (timeoutUntil && timeoutUntil > Date.now()) {
      const minsLeft = Math.ceil((timeoutUntil - Date.now()) / 60000);
      return socket.emit('chat_flood_error', { message: `Bu sunucuda geçici olarak susturuldunuz. Kalan süre: ~${minsLeft} dakika.` });
    }

    if (targetSrv) {
      const senderLower = sender.username.toLowerCase();
      const member = targetSrv.members?.find((m) => m.username.toLowerCase() === senderLower);
      const senderAcc = registeredAccounts.get(senderLower);
      const screening = evaluateMemberScreeningGate({
        isOwnerOrAdmin: sender.role === 'admin' || isServerOwner(sender, targetSrv) || checkServerPermission(sender, targetSrv, 'manage_server'),
        onboarding: targetSrv.onboarding,
        memberJoinedAtIso: member?.joinedAt,
        rulesAccepted: Boolean(member?.rulesAcceptedAt),
        accountCreatedAtIso: senderAcc?.createdAt,
        content: rawContent,
      });
      if (!screening.allowed) {
        return socket.emit('chat_flood_error', { message: screening.reason || 'Sunucu kurallarını onaylamadan mesaj gönderemezsiniz.' });
      }
    }

    if (sender.role !== 'admin') {
      const maxLen = systemConfig.maxMessageLength || 2000;
      if (rawContent.length > maxLen) {
        return socket.emit('chat_flood_error', { message: `Mesajınız sistem mesaj uzunluğu sınırını (${maxLen} karakter) aşıyor.` });
      }
      if (systemConfig.globalBlockLinks && /(https?:\/\/|discord\.gg\/|www\.)/i.test(rawContent)) {
        return socket.emit('chat_flood_error', { message: 'Sistem Güvenlik Filtresi: Harici bağlantı paylaşımı tüm sunucularda kapatılmıştır.' });
      }
      if (Array.isArray(systemConfig.globalBannedWords) && systemConfig.globalBannedWords.length > 0) {
        const lowerRawGlobal = rawContent.toLowerCase();
        if (systemConfig.globalBannedWords.some((w) => w && lowerRawGlobal.includes(w.toLowerCase()))) {
          return socket.emit('chat_flood_error', { message: 'Sistem Güvenlik Filtresi: Mesajınız global yasaklı kelime içerdiği için engellendi.' });
        }
      }
    }

    if (targetSrv?.autoModEnabled && sender.role !== 'admin') {
      if (targetSrv.autoModConfig?.blockLinks && /(https?:\/\/|discord\.gg\/|www\.)/i.test(rawContent)) {
        return socket.emit('chat_flood_error', { message: 'Otomatik Moderasyon: Bu sunucuda harici bağlantı paylaşımı engellenmiştir.' });
      }
      const bannedWords = targetSrv.autoModConfig?.bannedWords || ['amk', 'aq', 'orospu', 'piç', 'sik'];
      const lowerRaw = rawContent.toLowerCase();
      if (bannedWords.some((w) => w && lowerRaw.includes(w.toLowerCase()))) {
        return socket.emit('chat_flood_error', { message: 'Otomatik Moderasyon: Mesajınız yasaklı kelime içerdiği için engellendi.' });
      }
    }

    if (isMessageFlooding(sender.id)) {
      return socket.emit('chat_flood_error', { message: 'Çok hızlı mesaj gönderiyorsunuz! Lütfen birkaç saniye bekleyin.' });
    }
    if (hasDangerousAttachment(attachments)) {
      addAuditLog('GUVENLIK_ENGELI', `${sender.username} zararlı/çalıştırılabilir dosya (.exe, .bat vb.) yüklemeye çalıştı ve engellendi.`, 'warn');
      return socket.emit('file_security_error', { message: 'Güvenlik gereği çalıştırılabilir veya tehlikeli dosya türleri (.exe, .bat, .cmd, .scr vb.) yüklenemez.' });
    }
    if (Array.isArray(attachments) && attachments.length > 0) {
      const maxBytes = (systemConfig.maxUploadSizeMb || 5) * 1024 * 1024;
      if (attachments.some((att) => (att.size || 0) > maxBytes || (att.url && att.url.length > maxBytes * 1.4))) {
        return socket.emit('file_security_error', { message: `Dosya boyutu sistem limitini (${systemConfig.maxUploadSizeMb || 5} MB) aşıyor.` });
      }
    }

    const textContent = sanitizeText(rawContent).slice(0, systemConfig.maxMessageLength || 2000);
    if (onBeforeMessageBroadcast) {
      const gate = onBeforeMessageBroadcast({ sender, server: targetSrv, channelId, content: textContent });
      if (gate && gate.blocked) {
        return socket.emit('chat_flood_error', { message: gate.reason || 'Otomatik Kural: Mesajınız sunucu kuralı nedeniyle engellendi.' });
      }
    }

    let cleanForumPost: ForumPostMeta | undefined;
    if (forumPost && typeof forumPost === 'object' && typeof forumPost.title === 'string') {
      const fTitle = sanitizeText(forumPost.title).trim().slice(0, 120);
      if (fTitle) {
        const fTags = Array.isArray(forumPost.tags)
          ? forumPost.tags.map((t) => sanitizeText(String(t || '')).trim().slice(0, 24)).filter(Boolean).slice(0, 5)
          : undefined;
        cleanForumPost = { title: fTitle, ...(fTags && fTags.length > 0 ? { tags: fTags } : {}) };
      }
    }

    let cleanForwarded: ForwardedFromMeta | undefined;
    if (forwardedFrom && typeof forwardedFrom === 'object' && typeof forwardedFrom.authorUsername === 'string') {
      cleanForwarded = {
        authorUsername: sanitizeText(forwardedFrom.authorUsername).trim().slice(0, 48),
        ...(typeof forwardedFrom.channelName === 'string' ? { channelName: sanitizeText(forwardedFrom.channelName).trim().slice(0, 48) } : {}),
        ...(typeof forwardedFrom.serverName === 'string' ? { serverName: sanitizeText(forwardedFrom.serverName).trim().slice(0, 64) } : {}),
        ...(typeof forwardedFrom.timestamp === 'string' ? { timestamp: sanitizeText(forwardedFrom.timestamp).trim().slice(0, 24) } : {}),
      };
    }

    const cleanPoll = sanitizePollPayload(poll, sanitizeText);
    const sanitizedAttachments = Array.isArray(attachments)
      ? attachments.map((att) => ({
          id: att.id,
          name: att.name,
          size: att.size,
          type: att.type,
          url: att.url,
          ...(att.e2ee && att.e2ee.v === 1 && typeof att.e2ee.iv === 'string'
            ? {
                e2ee: {
                  iv: att.e2ee.iv,
                  origName: String(att.e2ee.origName || '').slice(0, 140),
                  origType: String(att.e2ee.origType || 'application/octet-stream').slice(0, 80),
                  origSize: Number(att.e2ee.origSize) || 0,
                  v: 1 as const,
                },
              }
            : {}),
        }))
      : [];

    const validTtlSeconds = clampTtlSeconds(ttlSeconds);
    const expiresAtIso = validTtlSeconds ? new Date(Date.now() + validTtlSeconds * 1000).toISOString() : undefined;

    const newMessage: Message = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      serverId,
      channelId,
      author: { id: sender.id, username: sender.username, avatar: sender.avatar },
      content: textContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      attachments: sanitizedAttachments,
      reactions: {},
      isPinned: false,
      poll: cleanPoll,
      replyTo: replyTo
        ? { id: replyTo.id, username: sanitizeText(replyTo.username), content: sanitizeText(replyTo.content).slice(0, 140) }
        : undefined,
      ...(expiresAtIso ? { expiresAt: expiresAtIso } : {}),
      ...(cleanForumPost ? { forumPost: cleanForumPost } : {}),
      ...(cleanForwarded ? { forwardedFrom: cleanForwarded } : {}),
    };

    if (!messages[channelId]) messages[channelId] = [];
    messages[channelId].push(newMessage);
    saveChannelMessageUpsert(channelId, messages[channelId], newMessage);
    onMessageCreated?.();
    emitToChannelAudience(channelId, serverId, 'new_message', newMessage);
    onAfterMessageBroadcast?.({ sender, server: targetSrv, message: newMessage });

    const pushBodyPreview =
      textContent.startsWith('[E2EE:v1]') || textContent.startsWith('E2EE_V1:')
        ? '🔒 Şifreli bir mesaj gönderdi'
        : (textContent || (attachments?.length ? '📎 Dosya eki gönderdi' : 'Yeni mesaj')).slice(0, 140);

    if (channelId.startsWith('dm-') || serverId === 'direct-messages') {
      const dmPair = parseDmChannelParticipants(channelId);
      const senderLower = sender.username.toLowerCase();
      for (const targetName of (dmPair || []).filter((n) => n && n !== senderLower)) {
        const isOnlineActive = Array.from(activeUsers.values()).some(
          (u) => u.username.toLowerCase() === targetName && u.status !== 'offline' && u.status !== 'dnd'
        );
        if (!isOnlineActive) {
          void sendWebPushToUsername(targetName, {
            title: `${sender.username} (Direkt Mesaj)`,
            body: pushBodyPreview,
            url: `/?dm=${encodeURIComponent(sender.username)}`,
            channelId,
            dmUsername: sender.username,
          });
        }
      }
    } else if (textContent.includes('@')) {
      const mentionMatches = textContent.match(/@([a-zA-Z0-9_.\-çğıöşüÇĞİÖŞÜ]+)/g) || [];
      const uniqueTargets = new Set(mentionMatches.map((m) => m.slice(1).toLowerCase()));
      uniqueTargets.delete(sender.username.toLowerCase());
      uniqueTargets.delete('ai');
      uniqueTargets.delete('bot');
      for (const targetName of uniqueTargets) {
        const acc = registeredAccounts.get(targetName);
        if (!acc) continue;
        if (!canUserAccessChannel({ id: acc.id, accountId: acc.id, username: acc.username, role: acc.role }, channelId, servers, serverId, messages[channelId], groupDms)) {
          continue;
        }
        const isOnlineActive = Array.from(activeUsers.values()).some((u) => u.username.toLowerCase() === targetName && u.status !== 'offline');
        if (!isOnlineActive) {
          void sendWebPushToUsername(acc.username, {
            title: `${sender.username} senden bahsetti`,
            body: pushBodyPreview,
            url: `/?channel=${encodeURIComponent(channelId)}`,
            channelId,
          });
        }
      }
    }

    const userAcc = registeredAccounts.get(sender.username.toLowerCase());
    if (userAcc) {
      userAcc.xp = (userAcc.xp || 0) + 20;
      const newLevel = Math.floor(Math.sqrt(userAcc.xp / 100)) + 1;
      const oldLevel = userAcc.level || 1;
      userAcc.level = newLevel;
      saveAccounts(registeredAccounts);
      if (newLevel > oldLevel) {
        addAuditLog('SEVIYE_ATLAMA', `${sender.username} Seviye ${newLevel}'e yükseldi! 🎉`, 'info');
        emitToRelevantUsers(sender, 'user_level_up', { username: sender.username, level: newLevel, xp: userAcc.xp });
      }
    }

    addMemberXP(serverId, sender, 15 + Math.floor(Math.random() * 10), true);
    scheduleBotAndSlashReplies(deps, sender, serverId, channelId, textContent);
  });

  socket.on('forward_message', (rawPayload: unknown) => {
    const sender = activeUsers.get(socket.id);
    if (!sender) return;
    if (sender.role !== 'admin' && !socketEventLimiter.allow(socket.id, 'forward_message', 10, 30_000)) {
      return socket.emit('chat_flood_error', { message: 'Çok sık mesaj iletiyorsunuz. Lütfen bekleyin.' });
    }
    const check = validatePayload<{ sourceChannelId: string; messageId: string; targetChannelId: string; targetServerId?: string }>(
      rawPayload,
      {
        sourceChannelId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
        messageId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
        targetChannelId: { type: 'string', required: true, minLen: 1, maxLen: 120 },
        targetServerId: { type: 'string', required: false, maxLen: 120 },
      }
    );
    if (!check.ok) return;

    const { sourceChannelId, messageId, targetChannelId, targetServerId } = check.data;
    const sourceMsgs = messages[sourceChannelId] || [];
    if (!canUserAccessChannel(sender, sourceChannelId, servers, undefined, sourceMsgs, groupDms)) {
      return socket.emit('server_action_error', { message: 'Kaynak mesaja erişim yetkiniz yok.' });
    }
    const srcMsg = resolveMsg(sourceChannelId, messageId);
    if (!srcMsg) return;
    if (!canUserAccessChannel(sender, targetChannelId, servers, targetServerId, messages[targetChannelId], groupDms)) {
      return socket.emit('server_action_error', { message: 'Hedef kanala mesaj gönderme yetkiniz yok.' });
    }

    const destServer = findServerByChannelId(servers, targetChannelId, targetServerId);
    const destChannel = destServer?.channels.find((c) => c.id === targetChannelId);
    if (destServer && destChannel) {
      const destPerms = resolveChannelPermissions(sender, destServer, destChannel);
      if (!destPerms.send_messages) return socket.emit('server_action_error', { message: 'Hedef kanala mesaj gönderme yetkiniz yok.' });
      if (Array.isArray(srcMsg.attachments) && srcMsg.attachments.length > 0 && !destPerms.attach_files) {
        return socket.emit('server_action_error', { message: 'Hedef kanala dosya ekleme yetkiniz yok.' });
      }
    }
    if (destChannel?.type === 'announcement' && destServer && !checkServerPermission(sender, destServer, 'manage_channels')) {
      return socket.emit('server_action_error', { message: 'Duyuru kanalına yalnızca yetkililer mesaj iletebilir.' });
    }

    const srcServer = findServerByChannelId(servers, sourceChannelId, srcMsg.serverId);
    const srcChannel = srcServer?.channels.find((c) => c.id === sourceChannelId);
    const destSrvId =
      destServer?.id || (targetChannelId.startsWith('dm-') || targetChannelId.startsWith('gdm-') ? 'direct-messages' : targetServerId || 'direct-messages');

    const forwardedMsg: Message = {
      id: `msg-fwd-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      serverId: destSrvId,
      channelId: targetChannelId,
      author: { id: sender.id, username: sender.username, avatar: sender.avatar },
      content: srcMsg.content,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      attachments: Array.isArray(srcMsg.attachments) ? srcMsg.attachments.map((a) => ({ ...a })) : [],
      reactions: {},
      isPinned: false,
      forwardedFrom: {
        authorUsername: srcMsg.author.username,
        channelName: srcChannel?.name,
        serverName: srcServer?.name,
        timestamp: srcMsg.timestamp,
      },
    };

    if (!messages[targetChannelId]) messages[targetChannelId] = [];
    messages[targetChannelId].push(forwardedMsg);
    saveChannelMessageUpsert(targetChannelId, messages[targetChannelId], forwardedMsg);
    onMessageCreated?.();
    emitToChannelAudience(targetChannelId, destSrvId, 'new_message', forwardedMsg);
  });
}
