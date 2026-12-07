import { z } from 'zod';

const idString = z.string().trim().min(1).max(160);

export const sendMessageSocketSchema = z.object({
  channelId: idString,
  content: z.string().max(8000).optional(),
  replyToId: z.string().max(160).optional(),
  replyToUsername: z.string().max(64).optional(),
  replyToContent: z.string().max(500).optional(),
  attachments: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  stickerUrl: z.string().max(2048).optional(),
  expiresInSeconds: z.number().int().min(5).max(86400 * 30).optional(),
  scheduledAt: z.number().int().positive().optional(),
  silent: z.boolean().optional(),
  poll: z.record(z.string(), z.unknown()).optional(),
  actionButtons: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
});

export const editMessageSocketSchema = z.object({
  channelId: idString,
  messageId: idString,
  content: z.string().trim().min(1).max(8000),
});

export const deleteMessageSocketSchema = z.object({
  channelId: idString,
  messageId: idString,
});

export const toggleReactionSocketSchema = z.object({
  channelId: idString,
  messageId: idString,
  emoji: z.string().trim().min(1).max(64),
});

export const pinMessageSocketSchema = z.object({
  channelId: idString,
  messageId: idString,
  pinned: z.boolean().optional(),
});

export const dmMessageSocketSchema = z.object({
  targetUserId: idString.optional(),
  targetUsername: idString.optional(),
  roomId: idString.optional(),
  content: z.string().max(8000).optional(),
  attachments: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
});

export const watchTogetherStartSchema = z.object({
  channelId: idString,
  videoId: z.string().trim().min(1).max(128),
  title: z.string().trim().max(200).optional(),
});

export const watchTogetherActionSchema = z.object({
  channelId: idString,
  action: z.enum(['play', 'pause', 'seek']),
  currentTime: z.number().min(0).max(86400).optional(),
});

export const minigameStartSchema = z.object({
  channelId: idString,
  game: z.enum(['xox', 'typeracer']),
});

export const minigameMoveSchema = z.object({
  channelId: idString,
  index: z.number().int().min(0).max(100),
});

export const channelIdOnlySchema = z.object({
  channelId: idString,
});

export const drawGuessGuessSchema = z.object({
  channelId: idString,
  text: z.string().trim().min(1).max(200),
});

export const triviaAnswerSchema = z.object({
  channelId: idString,
  optionIndex: z.number().int().min(0).max(10),
});

export const wordChainSubmitSchema = z.object({
  channelId: idString,
  word: z.string().trim().min(1).max(64),
});

export const tournamentWinnerSchema = z.object({
  channelId: idString,
  matchId: idString,
  winner: z.string().trim().min(1).max(64),
});
