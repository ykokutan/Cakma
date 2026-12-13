import fs from 'node:fs';
import path from 'node:path';
import type { SqliteKvBackend } from '../../sqliteStore.js';
import type {
  SocialCommentRecord,
  SocialFollowRecord,
  SocialPostRecord,
  SocialStoryRecord,
  SocialTipRecord,
} from '../../types.js';
import { logger } from '../../utils/logger.js';

export interface PersistedSocialPlatformState {
  posts: SocialPostRecord[];
  comments: SocialCommentRecord[];
  follows: SocialFollowRecord[];
  stories: SocialStoryRecord[];
  tips: SocialTipRecord[];
}

const DEFAULT_STATE: PersistedSocialPlatformState = {
  posts: [],
  comments: [],
  follows: [],
  stories: [],
  tips: [],
};

const KV_KEY = 'social_platform_v1';

export class SocialPlatformStore {
  private readonly filePath: string;
  private readonly sqlite?: SqliteKvBackend;
  private readonly syncFts?: (posts: SocialPostRecord[]) => void;
  public state: PersistedSocialPlatformState;

  constructor(
    persistentDir: string,
    sqlite?: SqliteKvBackend,
    syncFts?: (posts: SocialPostRecord[]) => void
  ) {
    this.filePath = path.join(persistentDir, 'social_platform.json');
    this.sqlite = sqlite;
    this.syncFts = syncFts;
    this.state = this.load();
  }

  private load(): PersistedSocialPlatformState {
    try {
      const fromSqlite = this.sqlite?.importLegacy?.<PersistedSocialPlatformState>(KV_KEY, this.filePath);
      if (fromSqlite && typeof fromSqlite === 'object') {
        const normalized = this.normalize(fromSqlite);
        this.syncFts?.(normalized.posts);
        return normalized;
      }
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as PersistedSocialPlatformState;
        const normalized = this.normalize(raw);
        this.syncFts?.(normalized.posts);
        return normalized;
      }
    } catch (err) {
      logger.warn('SocialPlatformStore yüklenemedi, boş durumla başlatılıyor.', { err: String(err) });
    }
    return { posts: [], comments: [], follows: [], stories: [], tips: [] };
  }

  private normalize(raw: Partial<PersistedSocialPlatformState> | null | undefined): PersistedSocialPlatformState {
    return {
      posts: Array.isArray(raw?.posts) ? raw.posts : [],
      comments: Array.isArray(raw?.comments) ? raw.comments : [],
      follows: Array.isArray(raw?.follows) ? raw.follows : [],
      stories: Array.isArray(raw?.stories) ? raw.stories : [],
      tips: Array.isArray(raw?.tips) ? raw.tips : [],
    };
  }

  save(): void {
    this.pruneExpiredStories();
    try {
      this.syncFts?.(this.state.posts);
      if (this.sqlite?.isActive() && this.sqlite.set(KV_KEY, this.state)) {
        return;
      }
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch (err) {
      logger.error('SocialPlatformStore kaydedilemedi.', { err: String(err) });
    }
  }

  pruneExpiredStories(): number {
    const nowMs = Date.now();
    const before = this.state.stories.length;
    this.state.stories = this.state.stories.filter((s) => Date.parse(s.expiresAt) > nowMs);
    return before - this.state.stories.length;
  }

  getSnapshot(): PersistedSocialPlatformState {
    return this.state || { ...DEFAULT_STATE };
  }
}
