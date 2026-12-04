import { describe, expect, it, vi } from 'vitest';
import {
  capMessagesForOfflineCache,
  isIndexedDbAvailable,
  loadAllCachedChannels,
  loadCachedChannelMessages,
  MAX_CACHED_MESSAGES_PER_CHANNEL,
} from '../offlineCacheDb';
import {
  dismissNativeIncomingCallNotification,
  showNativeIncomingCallNotification,
  subscribeNativeCallActions,
} from '../mobileVoiceBridge';
import type { Message } from '../../types';

function makeMsg(id: string): Message {
  return {
    id,
    serverId: 'srv-1',
    channelId: 'ch-1',
    author: { id: 'u1', username: 'yusuf', avatar: '🎮' },
    content: `Mesaj ${id}`,
    timestamp: '11:20',
  };
}

describe('v2.1.0 offline IndexedDB cache & Android incoming call bridge', () => {
  it('caps cached messages per channel cleanly and degrades safely without indexedDB', async () => {
    const many = Array.from({ length: 135 }, (_, i) => makeMsg(`m-${i + 1}`));
    const capped = capMessagesForOfflineCache(many);
    expect(capped.length).toBe(MAX_CACHED_MESSAGES_PER_CHANNEL);
    expect(capped[0].id).toBe('m-36');
    expect(capped[capped.length - 1].id).toBe('m-135');

    expect(isIndexedDbAvailable()).toBe(false);
    expect(await loadCachedChannelMessages('ch-1')).toEqual([]);
    expect(await loadAllCachedChannels()).toEqual({});
  });

  it('dispatches native incoming call notification actions safely in browser context', () => {
    expect(() => showNativeIncomingCallNotification('Ali', 'call-1')).not.toThrow();
    expect(() => dismissNativeIncomingCallNotification()).not.toThrow();

    const onAccept = vi.fn();
    const onDecline = vi.fn();
    const unsubscribe = subscribeNativeCallActions({ onAccept, onDecline });
    expect(typeof unsubscribe).toBe('function');
    unsubscribe();
  });
});
