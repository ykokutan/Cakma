import { describe, expect, it } from 'vitest';
import {
  SETTINGS_BACKUP_VERSION,
  applyPortableUserSettings,
  collectPortableUserSettings,
  resetSettingsCategoryDefaults,
  validateSettingsProfileImport,
  type StorageLike,
} from '../settingsProfileBackup';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Record<string, string> } {
  const store: Record<string, string> = { ...initial };
  return {
    store,
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => {
      store[k] = v;
    },
    removeItem: (k) => {
      delete store[k];
    },
  };
}

describe('v2.4.0 Settings Profile Backup & Reset', () => {
  it('collects only safe portable preferences and excludes auth/token keys', () => {
    const storage = createMemoryStorage({
      dc_ui_theme: 'midnight',
      dsp_pttKey: 'Mouse4',
      dc_clone_auth: '{"token":"SECRET_JWT"}',
      cakma_saved_accounts_v1: '[{"username":"root","token":"XYZ"}]',
      e2ee_private_key: 'SENSITIVE',
    });

    const backup = collectPortableUserSettings(storage, '2.4.0');
    expect(backup.version).toBe(SETTINGS_BACKUP_VERSION);
    expect(backup.entries.dc_ui_theme).toBe('midnight');
    expect(backup.entries.dsp_pttKey).toBe('Mouse4');
    expect(backup.entries.dc_clone_auth).toBeUndefined();
    expect(backup.entries.cakma_saved_accounts_v1).toBeUndefined();
    expect(backup.entries.e2ee_private_key).toBeUndefined();
  });

  it('validates imports, rejects injected forbidden keys, and resets categories cleanly', () => {
    const invalid = validateSettingsProfileImport({ version: 99, entries: {} });
    expect(invalid.ok).toBe(false);

    const validated = validateSettingsProfileImport({
      version: 1,
      exportedAt: '2026-12-06T00:00:00Z',
      entries: {
        dc_ui_theme: 'aurora',
        dc_clone_auth: 'HIJACKED',
        unknown_random_key: 'nope',
      },
    });
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(Object.keys(validated.backup.entries)).toEqual(['dc_ui_theme']);
      const target = createMemoryStorage({ dc_clone_auth: 'ORIGINAL' });
      const count = applyPortableUserSettings(validated.backup, target);
      expect(count).toBe(1);
      expect(target.store.dc_ui_theme).toBe('aurora');
      expect(target.store.dc_clone_auth).toBe('ORIGINAL');

      const removed = resetSettingsCategoryDefaults('appearance', target);
      expect(removed).toBeGreaterThan(0);
      expect(target.store.dc_ui_theme).toBeUndefined();
    }
  });
});
