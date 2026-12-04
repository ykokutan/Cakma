import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearLiveCaptionBuffer,
  getLiveCaptionCount,
  getLiveCaptionTranscript,
  pushLiveCaptionEntry,
} from '../liveCaptionBus';

describe('v2.1.0 live captions to meeting notes bus', () => {
  beforeEach(() => {
    clearLiveCaptionBuffer('ch-voice-1');
  });

  it('buffers, deduplicates updates, formats transcript, and clears cleanly', () => {
    pushLiveCaptionEntry('ch-voice-1', {
      id: 'cap-1',
      time: '11:15:00',
      author: 'yusuf',
      source: 'user',
      sourceLang: 'tr',
      text: 'Toplantıya başlıyoruz',
    });
    pushLiveCaptionEntry('ch-voice-1', {
      id: 'cap-1',
      time: '11:15:00',
      author: 'yusuf',
      source: 'user',
      sourceLang: 'tr',
      text: 'Toplantıya başlıyoruz',
      translatedText: 'We are starting the meeting',
    });
    pushLiveCaptionEntry('ch-voice-1', {
      id: 'cap-2',
      time: '11:15:08',
      author: 'ali',
      source: 'user',
      sourceLang: 'tr',
      text: 'Tamamdır hazırım',
    });

    expect(getLiveCaptionCount('ch-voice-1')).toBe(2);
    const transcript = getLiveCaptionTranscript('ch-voice-1');
    expect(transcript).toContain('[11:15:00] yusuf: Toplantıya başlıyoruz (We are starting the meeting)');
    expect(transcript).toContain('[11:15:08] ali: Tamamdır hazırım');

    clearLiveCaptionBuffer('ch-voice-1');
    expect(getLiveCaptionCount('ch-voice-1')).toBe(0);
    expect(getLiveCaptionTranscript('ch-voice-1')).toBe('');
  });
});
