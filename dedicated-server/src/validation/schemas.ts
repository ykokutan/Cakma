import { z } from 'zod';

const idString = z.string().trim().min(1).max(160);

export const dedicatedAuthRegisterSchema = z.object({
  username: z.string().trim().min(2).max(64),
  email: z.string().trim().email().max(128).optional().or(z.literal('')),
  password: z.string().min(1).max(256),
  avatar: z.string().max(4096).optional(),
  acceptedTerms: z.boolean().optional(),
});

export const dedicatedAuthLoginSchema = z.object({
  usernameOrEmail: z.string().trim().min(1).max(128),
  password: z.string().min(1).max(256),
});

export const dedicatedSendMessageSchema = z.object({
  channelId: idString,
  content: z.string().max(8000).optional(),
  attachments: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  forumPost: z.record(z.string(), z.unknown()).optional(),
  replyTo: z.record(z.string(), z.unknown()).optional(),
  poll: z.record(z.string(), z.unknown()).optional(),
  ttlSeconds: z.union([z.number(), z.string(), z.null()]).optional(),
});

export const dedicatedEditMessageSchema = z.object({
  channelId: idString,
  messageId: idString,
  newContent: z.string().trim().min(1).max(4000),
});

export const dedicatedDeleteMessageSchema = z.object({
  channelId: idString,
  messageId: idString,
});

export const dedicatedCreateChannelSchema = z.object({
  name: z.string().trim().min(1).max(64),
  type: z.enum(['text', 'voice', 'announcement', 'forum', 'stage', 'wiki', 'kanban']).optional(),
  topic: z.string().trim().max(300).optional(),
  categoryId: z.string().max(160).nullable().optional(),
  isLocked: z.boolean().optional(),
  password: z.string().max(128).optional(),
  collabMode: z.enum(['members', 'admins_only']).optional(),
});

export const dedicatedJoinVoiceSchema = z.object({
  channelId: idString,
});

export const dedicatedTranslateBodySchema = z.object({
  text: z.string().trim().min(1).max(2500),
  targetLang: z.string().trim().min(2).max(16).optional().default('tr'),
  sourceLang: z.string().trim().min(2).max(16).optional().default('auto'),
});

export const dedicatedRevokeLicenseBodySchema = z.object({
  licenseKey: z.string().trim().min(4).max(256).optional(),
  licenseId: z.string().trim().min(1).max(128).optional(),
  reason: z.string().trim().max(500).optional(),
});

export const dedicatedUpdateProfileSchema = z.object({
  statusMessage: z.string().max(200).optional(),
  bio: z.string().max(600).optional(),
  bannerColor: z.string().max(120).optional(),
  avatar: z.string().max(4096).optional(),
});

export const dedicatedBulkDeleteSchema = z.object({
  channelId: idString,
  messageIds: z.array(z.string().trim().min(1).max(160)).min(1).max(100),
});
