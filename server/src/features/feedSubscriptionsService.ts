import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, Request, RequestHandler } from 'express';
import type { Message, Server, ServerPermission, User } from '../types.js';
import { validateExternalWebhookUrl, type AuthenticatedRequest } from '../utils/adminAuth.js';
import { getPersistentDir } from '../storage.js';

export interface ParsedFeedItem {
  id: string;
  title: string;
  link: string;
  publishedAt?: string;
}

export interface FeedSubscription {
  id: string;
  serverId: string;
  channelId: string;
  url: string;
  label: string;
  createdBy: string;
  lastItemId?: string;
  lastCheckedAt?: string;
  createdAt: string;
}

function decodeBasicXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractXmlTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeBasicXmlEntities(m[1]).replace(/<[^>]+>/g, '').trim() : '';
}

function extractAtomLink(block: string): string {
  const hrefMatch = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch) return decodeBasicXmlEntities(hrefMatch[1]);
  return extractXmlTag(block, 'link');
}

export function parseFeedXml(xmlText: string): ParsedFeedItem[] {
  const raw = String(xmlText || '');
  if (!raw.trim()) return [];

  const items: ParsedFeedItem[] = [];

  // RSS 2.0 <item> blocks
  const rssMatches = raw.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const block of rssMatches.slice(0, 20)) {
    const title = extractXmlTag(block, 'title') || 'Yeni Gönderi';
    const link = extractXmlTag(block, 'link');
    const guid = extractXmlTag(block, 'guid') || link || title;
    const pubDate = extractXmlTag(block, 'pubDate');
    if (link || title) {
      items.push({ id: guid.slice(0, 240), title: title.slice(0, 200), link, publishedAt: pubDate });
    }
  }
  if (items.length > 0) return items;

  // Atom <entry> blocks (GitHub Releases, YouTube feeds/videos.xml, etc.)
  const atomMatches = raw.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  for (const block of atomMatches.slice(0, 20)) {
    const title = extractXmlTag(block, 'title') || 'Yeni Güncelleme';
    const link = extractAtomLink(block);
    const id = extractXmlTag(block, 'id') || link || title;
    const updated = extractXmlTag(block, 'updated') || extractXmlTag(block, 'published');
    if (link || title) {
      items.push({ id: id.slice(0, 240), title: title.slice(0, 200), link, publishedAt: updated });
    }
  }
  return items;
}

export class FeedSubscriptionStore {
  private filePath: string;
  private subs: FeedSubscription[] = [];

  constructor(filePath = path.join(getPersistentDir(), 'feed_subscriptions.json')) {
    this.filePath = filePath;
    this.load();
  }

  private load() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      if (Array.isArray(parsed)) this.subs = parsed as FeedSubscription[];
    } catch {
      this.subs = [];
    }
  }

  private persist() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      fs.writeFileSync(tmp, JSON.stringify(this.subs, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // ignore disk failure
    }
  }

  listByServer(serverId: string): FeedSubscription[] {
    return this.subs.filter((s) => s.serverId === serverId);
  }

  listAll(): FeedSubscription[] {
    return [...this.subs];
  }

  add(input: { serverId: string; channelId: string; url: string; label: string; createdBy: string }): FeedSubscription {
    const sub: FeedSubscription = {
      id: `feed-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      serverId: input.serverId,
      channelId: input.channelId,
      url: input.url.trim(),
      label: input.label.trim().slice(0, 64) || 'RSS Akışı',
      createdBy: input.createdBy,
      createdAt: new Date().toISOString(),
    };
    this.subs.push(sub);
    this.persist();
    return sub;
  }

  remove(serverId: string, feedId: string): boolean {
    const before = this.subs.length;
    this.subs = this.subs.filter((s) => !(s.serverId === serverId && s.id === feedId));
    if (this.subs.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  markChecked(feedId: string, lastItemId?: string) {
    const target = this.subs.find((s) => s.id === feedId);
    if (!target) return;
    target.lastCheckedAt = new Date().toISOString();
    if (lastItemId) target.lastItemId = lastItemId;
    this.persist();
  }
}

export async function pollSingleFeedSubscription(
  sub: FeedSubscription,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; newItem?: ParsedFeedItem; error?: string }> {
  const ssrfCheck = await validateExternalWebhookUrl(sub.url);
  if (!ssrfCheck.ok) {
    return { ok: false, error: ssrfCheck.error || 'Güvenlik nedeniyle URL reddedildi.' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetchImpl(sub.url, {
      method: 'GET',
      headers: { 'User-Agent': 'CakmaFeedBot/1.0', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { ok: false, error: `HTTP ${resp.status}` };
    }
    const xml = (await resp.text()).slice(0, 512_000);
    const parsed = parseFeedXml(xml);
    if (parsed.length === 0) {
      return { ok: true };
    }
    const latest = parsed[0];
    if (sub.lastItemId && sub.lastItemId === latest.id) {
      return { ok: true };
    }
    return { ok: true, newItem: latest };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Akış alınamadı.' };
  } finally {
    clearTimeout(timeout);
  }
}

export interface FeedRoutesDeps {
  requireAuth: RequestHandler;
  store: FeedSubscriptionStore;
  servers: Server[];
  checkServerPermission: (user: User, server: Server, perm: ServerPermission) => boolean;
  isUserServerOwner: (user: Pick<User, 'id' | 'accountId' | 'username' | 'role'>, server: Server) => boolean;
  appendChannelMessage: (serverId: string, channelId: string, msg: Message) => void;
}

export function registerFeedSubscriptionRoutes(app: Express, deps: FeedRoutesDeps): void {
  const canManage = (req: Request, srv: Server): boolean => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const userObj = {
      id: authUser.account.id,
      accountId: authUser.account.id,
      username: authUser.username,
      avatar: authUser.account.avatar,
      status: 'online' as const,
      role: authUser.role,
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
    };
    return (
      authUser.role === 'admin' ||
      deps.isUserServerOwner(userObj, srv) ||
      deps.checkServerPermission(userObj, srv, 'manage_server')
    );
  };

  app.get('/api/servers/:serverId/feeds', deps.requireAuth, (req: Request, res) => {
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManage(req, srv)) return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    res.json({ ok: true, feeds: deps.store.listByServer(srv.id) });
  });

  app.post('/api/servers/:serverId/feeds', deps.requireAuth, async (req: Request, res) => {
    const authUser = (req as AuthenticatedRequest).authUser!;
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManage(req, srv)) return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });

    const channelId = String(req.body?.channelId || '').trim();
    const url = String(req.body?.url || '').trim();
    const label = String(req.body?.label || 'RSS / Atom Akışı').trim();
    if (!channelId || !srv.channels.some((c) => c.id === channelId)) {
      return res.status(400).json({ ok: false, error: 'Geçerli bir hedef kanal seçin.' });
    }
    const ssrfCheck = await validateExternalWebhookUrl(url);
    if (!ssrfCheck.ok) {
      return res.status(400).json({ ok: false, error: ssrfCheck.error || 'Geçersiz veya engellenmiş akış URL.' });
    }
    if (deps.store.listByServer(srv.id).length >= 25) {
      return res.status(400).json({ ok: false, error: 'Sunucu başına en fazla 25 akış eklenebilir.' });
    }
    const created = deps.store.add({
      serverId: srv.id,
      channelId,
      url,
      label,
      createdBy: authUser.username,
    });
    return res.json({ ok: true, feed: created });
  });

  app.delete('/api/servers/:serverId/feeds/:feedId', deps.requireAuth, (req: Request, res) => {
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManage(req, srv)) return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    const removed = deps.store.remove(srv.id, req.params.feedId);
    if (!removed) return res.status(404).json({ ok: false, error: 'Akış bulunamadı.' });
    return res.json({ ok: true });
  });

  app.post('/api/servers/:serverId/feeds/:feedId/poll', deps.requireAuth, async (req: Request, res) => {
    const srv = deps.servers.find((s) => s.id === req.params.serverId);
    if (!srv) return res.status(404).json({ ok: false, error: 'Sunucu bulunamadı.' });
    if (!canManage(req, srv)) return res.status(403).json({ ok: false, error: 'Yetkiniz yok.' });
    const sub = deps.store.listByServer(srv.id).find((f) => f.id === req.params.feedId);
    if (!sub) return res.status(404).json({ ok: false, error: 'Akış bulunamadı.' });

    const outcome = await pollSingleFeedSubscription(sub);
    if (!outcome.ok) return res.status(400).json({ ok: false, error: outcome.error });
    deps.store.markChecked(sub.id, outcome.newItem?.id);
    if (outcome.newItem) {
      deps.appendChannelMessage(srv.id, sub.channelId, {
        id: `msg-feed-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        serverId: srv.id,
        channelId: sub.channelId,
        author: { id: 'system-feed', username: sub.label, avatar: '📡' },
        content: `📰 **${outcome.newItem.title}**${outcome.newItem.link ? `\n${outcome.newItem.link}` : ''}`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.json({ ok: true, posted: Boolean(outcome.newItem), item: outcome.newItem || null });
  });
}

export function startFeedPoller(deps: {
  store: FeedSubscriptionStore;
  appendChannelMessage: (serverId: string, channelId: string, msg: Message) => void;
}): NodeJS.Timeout {
  const timer = setInterval(async () => {
    for (const sub of deps.store.listAll()) {
      try {
        const outcome = await pollSingleFeedSubscription(sub);
        deps.store.markChecked(sub.id, outcome.newItem?.id);
        if (outcome.ok && outcome.newItem) {
          deps.appendChannelMessage(sub.serverId, sub.channelId, {
            id: `msg-feed-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            serverId: sub.serverId,
            channelId: sub.channelId,
            author: { id: 'system-feed', username: sub.label, avatar: '📡' },
            content: `📰 **${outcome.newItem.title}**${outcome.newItem.link ? `\n${outcome.newItem.link}` : ''}`,
            timestamp: new Date().toISOString(),
          });
        }
      } catch {
        // continue polling remaining feeds
      }
    }
  }, 5 * 60_000);
  timer.unref?.();
  return timer;
}
