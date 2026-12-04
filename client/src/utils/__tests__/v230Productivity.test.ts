import { describe, it, expect } from 'vitest';
import { findMatchedKeywords, normalizeKeywordAlerts } from '../keywordAlerts';
import {
  activateSavedAccountSession,
  loadSavedAccounts,
  removeSavedAccount,
  upsertSavedAccount,
} from '../accountSwitcherStore';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('v2.3.0 Productivity Features (Keyword Alerts & Account Switcher)', () => {
  it('normalizes keyword lists case-insensitively with Turkish locale support', () => {
    const list = normalizeKeywordAlerts(['  a ', 'Turnuva', 'turnuva', 'Acil', 'İSTANBUL']);
    expect(list).toEqual(['Turnuva', 'Acil', 'İSTANBUL']);

    expect(findMatchedKeywords('Yarın istanbul buluşması var', list)).toEqual(['İSTANBUL']);
    expect(findMatchedKeywords('Selam nasılsınız', list)).toEqual([]);
  });

  it('stores up to 5 token-based accounts without passwords and switches session cleanly', () => {
    const store = createMemoryStorage();
    for (let i = 1; i <= 6; i++) {
      upsertSavedAccount(
        {
          id: `u${i}`,
          username: `user${i}`,
          avatar: '🎮',
          serverHost: 'https://ses.example.com',
          token: `tok_${i}`,
        },
        store
      );
    }

    const saved = loadSavedAccounts(store);
    expect(saved).toHaveLength(5);
    expect(saved[0].username).toBe('user6');

    activateSavedAccountSession(saved[2], store);
    const activeRaw = JSON.parse(store.getItem('dc_clone_auth') || '{}');
    expect(activeRaw.username).toBe('user4');
    expect(activeRaw.token).toBe('tok_4');

    const afterRemove = removeSavedAccount('user4', 'https://ses.example.com', store);
    expect(afterRemove.some((a) => a.username === 'user4')).toBe(false);
  });
});
