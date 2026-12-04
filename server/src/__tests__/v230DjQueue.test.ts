import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSafeYouTubeId,
  sanitizeDjTrackPayload,
  enqueueDjTrack,
  toggleDjTrackUpvote,
  toggleDjSkipVote,
  type DjQueueRoomState,
} from '../features/djQueueHandlers.js';

describe('v2.3.0 Collaborative DJ Queue & Vote-Skip', () => {
  it('validates YouTube URLs/IDs and radio station presets safely', () => {
    assert.equal(extractSafeYouTubeId('https://www.youtube.com/watch?v=jfKfPfyJRdk'), 'jfKfPfyJRdk');
    assert.equal(extractSafeYouTubeId('https://youtu.be/4xDzrJKXOOY?t=42'), '4xDzrJKXOOY');
    assert.equal(extractSafeYouTubeId('javascript:alert(1)'), null);

    const yt = sanitizeDjTrackPayload({ mode: 'youtube', youtubeInput: 'jfKfPfyJRdk', title: 'Lofi Study' });
    assert.deepEqual(yt, { mode: 'youtube', youtubeId: 'jfKfPfyJRdk', title: 'Lofi Study' });

    const invalidRadio = sanitizeDjTrackPayload({ mode: 'radio', stationId: 'evil-station' });
    assert.equal(invalidRadio, null);
  });

  it('auto-starts first track, sorts queue by upvotes desc, and skips on majority vote', () => {
    let room: DjQueueRoomState = { channelId: 'voice-1', current: null, queue: [], skipVotes: [] };

    const first = enqueueDjTrack(
      room,
      { mode: 'youtube', youtubeId: 'jfKfPfyJRdk', title: 'Track 1' },
      'ali',
      100
    );
    assert.equal(first.startedImmediate, true);
    room = first.state;
    assert.equal(room.current?.title, 'Track 1');

    const second = enqueueDjTrack(
      room,
      { mode: 'radio', stationId: 'synthwave', title: 'Track 2' },
      'veli',
      200
    );
    room = second.state;

    const third = enqueueDjTrack(
      room,
      { mode: 'youtube', youtubeId: '4xDzrJKXOOY', title: 'Track 3' },
      'ayse',
      300
    );
    room = third.state;

    // Upvote Track 3 so it overtakes Track 2
    const track3Id = room.queue[1].id;
    room = toggleDjTrackUpvote(room, track3Id, 'ali');
    assert.equal(room.queue[0].title, 'Track 3');
    assert.equal(room.queue[0].upvotes.length, 2);

    // 3 room members -> majority is 2
    const vote1 = toggleDjSkipVote(room, 'ali', 3);
    assert.equal(vote1.advanced, false);
    assert.deepEqual(vote1.state.skipVotes, ['ali']);

    const vote2 = toggleDjSkipVote(vote1.state, 'ayse', 3);
    assert.equal(vote2.advanced, true);
    assert.equal(vote2.state.current?.title, 'Track 3');
    assert.equal(vote2.state.queue.length, 1);
    assert.deepEqual(vote2.state.skipVotes, []);
  });
});
