import { describe, it, expect } from 'vitest';
import { computeUserAchievements } from '../achievementsCatalog';
import { splitIntoBalancedTeams, formatTeamSplitMarkdown } from '../teamSplitter';

describe('v2.3.0 Community Features (Achievements & Team Splitter)', () => {
  it('computes unlocked achievements deterministically and preserves existing server badges', () => {
    const res = computeUserAchievements({
      messageCount: 1,
      voiceMinutes: 0,
      level: 5,
      hasE2eeKey: true,
      existingBadges: [
        {
          id: 'badge-gamer-win',
          name: 'Oyun Şampiyonu',
          icon: '🏆',
          description: 'Win',
          color: 'from-amber-500 to-orange-500',
        },
      ],
    });

    const map = new Map(res.map((r) => [r.id, r.unlocked]));
    expect(map.get('badge-first-msg')).toBe(true);
    expect(map.get('badge-chatter-100')).toBe(false);
    expect(map.get('badge-veteran-lv5')).toBe(true);
    expect(map.get('badge-e2ee-guardian')).toBe(true);
    expect(map.get('badge-gamer-win')).toBe(true);
  });

  it('splits participants cleanly into balanced teams and formats Markdown output', () => {
    const teams = splitIntoBalancedTeams(['ali', 'veli', 'ayse', 'fatma', 'ali'], 2, () => 0.4);
    expect(teams).toHaveLength(2);
    expect(teams[0].members.length + teams[1].members.length).toBe(4);
    expect(teams[0].members.length).toBe(2);
    expect(teams[1].members.length).toBe(2);

    const md = formatTeamSplitMarkdown(teams);
    expect(md).toContain('Mavi Takım');
    expect(md).toContain('Kırmızı Takım');
  });
});
