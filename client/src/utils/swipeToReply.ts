export const SWIPE_TO_REPLY_TRIGGER_PX = 56;
export const SWIPE_TO_REPLY_MAX_OFFSET_PX = 76;

export interface SwipeReplyEval {
  triggered: boolean;
  offsetPx: number;
}

export function evaluateSwipeToReply(dx: number, dy: number): SwipeReplyEval {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return { triggered: false, offsetPx: 0 };
  }
  if (dx <= 10 || Math.abs(dy) > Math.abs(dx) * 0.75) {
    return { triggered: false, offsetPx: 0 };
  }
  const offsetPx = Math.min(SWIPE_TO_REPLY_MAX_OFFSET_PX, Math.max(0, Math.round(dx)));
  return {
    triggered: dx >= SWIPE_TO_REPLY_TRIGGER_PX,
    offsetPx,
  };
}

export const VOICE_ROOM_REACTION_EMOJIS = ['🔥', '👏', '😂', '❤️', '🎉', '👀'] as const;

export function isAllowedVoiceReactionEmoji(emoji: unknown): emoji is (typeof VOICE_ROOM_REACTION_EMOJIS)[number] {
  return typeof emoji === 'string' && (VOICE_ROOM_REACTION_EMOJIS as readonly string[]).includes(emoji);
}
