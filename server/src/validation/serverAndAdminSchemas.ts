import { z } from 'zod';

const idString = z.string().trim().min(1).max(160);

export const webhookInboundParamsSchema = z.object({
  webhookId: idString,
  token: idString,
});

export const webhookInboundBodySchema = z.object({
  content: z.string().trim().max(4000).optional(),
  text: z.string().trim().max(4000).optional(),
  username: z.string().trim().max(64).optional(),
  avatar: z.string().trim().max(512).optional(),
}).refine((val) => Boolean((val.content && val.content.length > 0) || (val.text && val.text.length > 0)), {
  message: 'Webhook mesaj içeriği (content veya text) boş olamaz.',
});

export const antiRaidHttpSchema = z.object({
  enabled: z.boolean().optional(),
  level: z.enum(['off', 'moderate', 'strict', 'lockdown']).optional(),
  accountMinAgeHours: z.number().int().min(0).max(8760).optional(),
});

export const licenseRevokedWebhookSchema = z.object({
  licenseKey: z.string().trim().min(4).max(256).optional(),
  licenseId: z.string().trim().min(1).max(128).optional(),
  reason: z.string().trim().max(500).optional(),
}).refine((val) => Boolean(val.licenseKey || val.licenseId), {
  message: 'licenseKey veya licenseId gereklidir.',
});

export const paymentCheckoutHttpSchema = z.object({
  packageId: idString,
  provider: z.enum(['iyzico', 'stripe', 'papara', 'sandbox']).optional(),
  couponCode: z.string().trim().max(64).optional(),
  durationDays: z.number().int().min(1).max(3650).optional(),
  dedicatedServerName: z.string().trim().max(120).optional(),
  customerEmail: z.string().trim().email().max(128).optional(),
});

export const adminRevokeLicenseSocketSchema = z.object({
  licenseId: idString,
  reason: z.string().trim().max(500).optional(),
});

export const adminExtendLicenseSocketSchema = z.object({
  licenseId: idString,
  addDays: z.number().int().min(1).max(3650),
});

export const adminGenerateLicenseSocketSchema = z.object({
  ownerUsername: z.string().trim().min(1).max(64),
  maxUsers: z.number().int().min(5).max(50000).optional(),
  durationDays: z.number().int().min(1).max(3650).optional(),
  planName: z.string().trim().max(100).optional(),
  serverName: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const joinVoiceSocketSchema = z.object({
  channelId: idString,
  password: z.string().max(128).optional(),
});

export const moveVoiceUserSocketSchema = z.object({
  targetUserId: idString,
  targetChannelId: idString,
});

export const respondVoicePullInviteSocketSchema = z.object({
  requestId: idString,
  accepted: z.boolean(),
});

export const updateTempVoiceRoomSocketSchema = z.object({
  serverId: idString,
  channelId: idString,
  name: z.string().trim().min(1).max(64).optional(),
  userLimit: z.number().int().min(0).max(99).optional(),
  password: z.string().max(64).nullable().optional(),
});

export const serverEmojiAddSocketSchema = z.object({
  serverId: idString,
  name: z.string().trim().min(1).max(48),
  url: z.string().min(1).max(524288),
});

export const serverEmojiDeleteSocketSchema = z.object({
  serverId: idString,
  emojiId: idString,
});

export const blockUserSocketSchema = z.object({
  targetUsername: z.string().trim().min(1).max(64),
});

export const updateUserStateSocketSchema = z.object({
  isMuted: z.boolean().optional(),
  isDeafened: z.boolean().optional(),
  status: z.enum(['online', 'idle', 'dnd', 'offline']).optional(),
  avatar: z.string().max(4096).optional(),
});

export const adminServerMuteSocketSchema = z.object({
  targetUserId: idString,
  muted: z.boolean().optional(),
  deafened: z.boolean().optional(),
});

export const joinPublicServerSocketSchema = z.object({
  serverId: idString,
});

export const syncMessageDraftSocketSchema = z.object({
  channelId: z.string().trim().min(1).max(128),
  text: z.string().max(2000).optional().default(''),
});

export const voiceSpeakingSocketSchema = z.object({
  isSpeaking: z.boolean(),
});

export const screenShareStatusSocketSchema = z.object({
  isSharing: z.boolean(),
});

export const createBotBodySchema = z.object({
  name: z.string().trim().min(2).max(48),
  avatar: z.string().trim().max(64).optional(),
  description: z.string().trim().max(300).optional(),
  webhookUrl: z.string().trim().max(512).optional(),
  events: z.array(z.enum(['message_create', 'member_join', 'reaction_add'])).optional(),
  commands: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(32),
        description: z.string().trim().max(120),
        responseTemplate: z.string().trim().max(1000).optional(),
      })
    )
    .max(25)
    .optional(),
});

export const createAutomationBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  enabled: z.boolean().optional(),
  trigger: z.enum([
    'message_contains',
    'member_join',
    'keyword_spam',
    'reaction_threshold',
    'schedule_interval',
  ]),
  conditions: z.record(z.string(), z.unknown()).optional(),
  actions: z.array(z.record(z.string(), z.unknown())).min(1).max(10),
});

export const bookmarksUpsertBodySchema = z.object({
  message: z.record(z.string(), z.unknown()).optional(),
  note: z.string().max(300).optional(),
  tag: z.string().max(40).optional(),
  bookmarks: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
}).passthrough();

export const missedCallsAckBodySchema = z.object({
  ids: z.array(z.string().max(120)).max(200).optional(),
}).passthrough();

export const createReportBodySchema = z.object({
  targetUsername: z.string().trim().min(1, 'Şikayet edilecek kullanıcı adı belirtilmelidir.').max(64),
  reason: z.string().trim().min(3, 'Lütfen en az 3 karakterlik bir şikayet gerekçesi yazın.').max(1000),
  category: z.enum(['harassment', 'spam', 'illegal', 'malware', 'other']).optional(),
  serverId: z.string().trim().max(80).optional(),
  channelId: z.string().trim().max(120).optional(),
  messageId: z.string().trim().max(120).optional(),
}).passthrough();

export const resolveReportBodySchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  deleteMessage: z.boolean().optional(),
  resolutionNote: z.string().max(500).optional(),
}).passthrough();

export const acceptTermsBodySchema = z.object({
  version: z.string().trim().max(32).optional(),
}).passthrough();

export const createWebhookBodySchema = z.object({
  channelId: idString,
  name: z.string().trim().min(1, 'Webhook adı gerekli.').max(64),
  avatar: z.string().max(64).optional(),
}).passthrough();

export const createServerEventBodySchema = z.object({
  title: z.string().trim().min(1).max(120),
  scheduledAt: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
  createdBy: z.string().max(64).optional(),
  channelId: z.string().max(120).optional(),
  stageTopic: z.string().max(200).optional(),
  autoStartStage: z.boolean().optional(),
}).passthrough();

export const rsvpServerEventBodySchema = z.object({
  username: z.string().max(64).optional(),
}).passthrough();

export const userPrefsPatchBodySchema = z.record(z.string(), z.unknown());

export const kickServerMemberSocketSchema = z.object({
  serverId: idString,
  targetUserId: idString,
}).passthrough();

export const timeoutServerMemberSocketSchema = z.object({
  serverId: idString,
  targetUsername: z.string().trim().min(1).max(64),
  durationMinutes: z.number().min(0).max(40320),
}).passthrough();

export const deleteServerSocketSchema = z.object({
  serverId: idString,
}).passthrough();

export const leaveServerSocketSchema = z.object({
  serverId: idString,
}).passthrough();
