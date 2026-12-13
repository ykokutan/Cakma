import { z } from 'zod';

export const socialAttachmentSchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  url: z.string().trim().min(1).max(1024),
  name: z.string().trim().max(180).optional(),
  type: z.enum(['image', 'video', 'gif']),
});

export const socialPollInputSchema = z.object({
  question: z.string().trim().min(2).max(200),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(4),
  expiresHours: z.number().min(1).max(168).optional(),
});

export const socialVoiceInviteSchema = z.object({
  serverId: z.string().trim().min(1).max(120),
  serverName: z.string().trim().min(1).max(100),
  channelId: z.string().trim().min(1).max(120),
  channelName: z.string().trim().min(1).max(100),
});

export const socialChatShareSchema = z.object({
  serverName: z.string().trim().max(100).optional(),
  channelName: z.string().trim().max(100).optional(),
  originalAuthor: z.string().trim().min(1).max(64),
  excerpt: z.string().trim().min(1).max(1000),
});

export const createSocialPostBodySchema = z.object({
  content: z.string().max(2500).optional().default(''),
  visibility: z.enum(['public', 'followers', 'friends', 'server']).default('public'),
  serverId: z.string().trim().max(120).optional(),
  attachments: z.array(socialAttachmentSchema).max(4).optional().default([]),
  poll: socialPollInputSchema.optional(),
  voiceInvite: socialVoiceInviteSchema.optional(),
  chatShare: socialChatShareSchema.optional(),
  quotePostId: z.string().trim().max(120).optional(),
}).passthrough();

export const createSocialCommentBodySchema = z.object({
  content: z.string().trim().min(1, 'Yorum boş olamaz.').max(1000),
  parentCommentId: z.string().trim().max(120).optional(),
}).passthrough();

export const pollVoteSocialBodySchema = z.object({
  optionId: z.string().trim().min(1).max(80),
}).passthrough();

export const createSocialStoryBodySchema = z.object({
  mediaUrl: z.string().trim().max(1024).optional(),
  mediaType: z.enum(['image', 'video']).optional(),
  caption: z.string().trim().max(240).optional(),
  bgGradient: z.string().trim().max(120).optional(),
  visibility: z.enum(['public', 'followers', 'friends']).default('followers'),
}).passthrough();

export const storyReplyBodySchema = z.object({
  content: z.string().trim().min(1, 'Yanıt boş olamaz.').max(600),
}).passthrough();

export const tipSocialPostBodySchema = z.object({
  amountTry: z.number().finite().min(1).max(5000),
  message: z.string().trim().max(180).optional(),
}).passthrough();

export const reportSocialContentBodySchema = z.object({
  targetType: z.enum(['post', 'story', 'comment']),
  targetId: z.string().trim().min(1).max(120),
  category: z.enum(['harassment', 'spam', 'illegal', 'malware', 'other']).default('other'),
  reason: z.string().trim().min(3).max(500),
}).passthrough();

export const socialPrivacyPatchSchema = z.object({
  isPrivateSocial: z.boolean(),
}).passthrough();

export const followRequestRespondSchema = z.object({
  action: z.enum(['accept', 'decline']),
}).passthrough();

export const adminSocialRestrictSchema = z.object({
  restricted: z.boolean(),
}).passthrough();
