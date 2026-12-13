import crypto from 'node:crypto';
import express, { type Express, type Request, type RequestHandler, type Response } from 'express';
import type { ContentReport, RegisteredAccount } from '../../types.js';
import type { AuthenticatedRequest } from '../../utils/adminAuth.js';
import type { AdminPermission } from '../../utils/adminPermissions.js';
import {
  adminSocialRestrictSchema,
  reportSocialContentBodySchema,
  tipSocialPostBodySchema,
  validateBody,
} from '../../validation/index.js';
import type { SocialService } from './socialService.js';
import type { SocialPlatformStore } from './socialStore.js';

export interface SocialTipsAndModDeps {
  requireAuth: RequestHandler;
  requireAdminPermission: (perm: AdminPermission) => RequestHandler;
  store: SocialPlatformStore;
  service: SocialService;
  registeredAccounts: Map<string, RegisteredAccount>;
  saveAccounts: (accounts: Map<string, RegisteredAccount>) => void;
  contentReports: ContentReport[];
  saveContentReports: (reports: ContentReport[]) => void;
  emitToUserSockets: (username: string, event: string, payload: unknown) => void;
  addAuditLog?: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  sanitizeText: (input: string) => string;
}

export function registerSocialTipsAndModRoutes(app: Express, deps: SocialTipsAndModDeps): void {
  const {
    requireAuth,
    requireAdminPermission,
    store,
    service,
    registeredAccounts,
    saveAccounts,
    contentReports,
    saveContentReports,
    emitToUserSockets,
    addAuditLog,
    sanitizeText,
  } = deps;
  const json32 = express.json({ limit: '32kb' });

  app.post(
    '/api/social/posts/:postId/tip',
    requireAuth,
    json32,
    validateBody(tipSocialPostBodySchema),
    (req: Request, res: Response) => {
      const sender = (req as AuthenticatedRequest).authUser!.account;
      const post = store.state.posts.find((p) => p.id === req.params.postId);
      if (!post || !service.canViewPost(sender, post)) {
        return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
      }
      const recipient = service.getAccount(post.authorUsername);
      if (!recipient || recipient.isBanned) {
        return res.status(404).json({ ok: false, error: 'Gönderi sahibi bulunamadı.' });
      }
      if (sender.username.toLowerCase() === recipient.username.toLowerCase()) {
        return res.status(400).json({ ok: false, error: 'Kendi gönderinize bahşiş gönderemezsiniz.' });
      }

      const body = req.body as { amountTry: number; message?: string };
      const amount = Math.round(Number(body.amountTry) * 100) / 100;
      if (!Number.isFinite(amount) || amount < 1 || amount > 5000) {
        return res.status(400).json({ ok: false, error: 'Bahşiş tutarı ₺1 ile ₺5000 arasında olmalıdır.' });
      }

      const senderBalance = Number(sender.walletBalance || 0);
      if (senderBalance < amount) {
        return res.status(400).json({
          ok: false,
          error: `Yetersiz cüzdan bakiyesi (Mevcut: ₺${senderBalance.toFixed(2)}).`,
        });
      }

      sender.walletBalance = Math.round((senderBalance - amount) * 100) / 100;
      recipient.walletBalance = Math.round((Number(recipient.walletBalance || 0) + amount) * 100) / 100;
      post.tipsTotalTry = Math.round((post.tipsTotalTry + amount) * 100) / 100;
      post.tipsCount += 1;

      const tip = {
        id: `stip-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        postId: post.id,
        fromUsername: sender.username,
        toUsername: recipient.username,
        amountTry: amount,
        ...(body.message ? { message: sanitizeText(body.message).slice(0, 180) } : {}),
        createdAt: new Date().toISOString(),
      };
      store.state.tips.unshift(tip);
      if (store.state.tips.length > 2000) store.state.tips.length = 2000;

      saveAccounts(registeredAccounts);
      store.save();

      emitToUserSockets(sender.username, 'wallet_balance_updated', {
        walletBalance: sender.walletBalance,
        delta: -amount,
      });
      emitToUserSockets(recipient.username, 'wallet_balance_updated', {
        walletBalance: recipient.walletBalance,
        delta: amount,
      });
      service.notifyUser(recipient.username, {
        type: 'tip',
        fromUsername: sender.username,
        title: `₺${amount.toFixed(2)} bahşiş gönderdi`,
        body: tip.message
          ? `${sender.username}: "${tip.message}"`
          : `${sender.username} gönderini ₺${amount.toFixed(2)} ile destekledi.`,
        postId: post.id,
      });
      addAuditLog?.(
        'SOSYAL_BAHSIS',
        `${sender.username} -> ${recipient.username} (Gönderi ${post.id}): ₺${amount.toFixed(2)}`,
        'info'
      );

      return res.json({
        ok: true,
        tip,
        walletBalance: sender.walletBalance,
        tipsTotalTry: post.tipsTotalTry,
        tipsCount: post.tipsCount,
      });
    }
  );

  app.post(
    '/api/social/report',
    requireAuth,
    json32,
    validateBody(reportSocialContentBodySchema),
    (req: Request, res: Response) => {
      const reporter = (req as AuthenticatedRequest).authUser!.account;
      const body = req.body as {
        targetType: 'post' | 'story' | 'comment';
        targetId: string;
        category: ContentReport['category'];
        reason: string;
      };

      let targetUsername = 'unknown';
      let excerpt = '';
      if (body.targetType === 'post') {
        const post = store.state.posts.find((p) => p.id === body.targetId);
        if (!post) return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
        targetUsername = post.authorUsername;
        excerpt = post.content.slice(0, 180);
      } else if (body.targetType === 'story') {
        const story = store.state.stories.find((s) => s.id === body.targetId);
        if (!story) return res.status(404).json({ ok: false, error: 'Hikaye bulunamadı.' });
        targetUsername = story.authorUsername;
        excerpt = (story.caption || 'Medya hikayesi').slice(0, 180);
      } else {
        const comment = store.state.comments.find((c) => c.id === body.targetId);
        if (!comment) return res.status(404).json({ ok: false, error: 'Yorum bulunamadı.' });
        targetUsername = comment.authorUsername;
        excerpt = comment.content.slice(0, 180);
      }

      const report: ContentReport = {
        id: `rep-soc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        reporterUsername: reporter.username,
        targetUsername,
        channelId: `social-${body.targetType}`,
        messageId: body.targetId,
        messageExcerpt: excerpt,
        category: body.category,
        reason: sanitizeText(body.reason).trim().slice(0, 500),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      contentReports.unshift(report);
      saveContentReports(contentReports);
      addAuditLog?.(
        'SOSYAL_SIKAYET_5651',
        `${reporter.username}, @${targetUsername} (${body.targetType}:${body.targetId}) hakkında şikayet oluşturdu.`,
        'warn'
      );
      return res.status(201).json({ ok: true, report });
    }
  );

  app.get('/api/admin/social/overview', requireAdminPermission('manage_reports'), (_req: Request, res: Response) => {
    store.pruneExpiredStories();
    const restrictedUsers = Array.from(registeredAccounts.values())
      .filter((a) => a.socialShadowRestricted)
      .map((a) => ({ username: a.username, avatar: a.avatar, role: a.role }));

    return res.json({
      ok: true,
      stats: {
        postsCount: store.state.posts.length,
        commentsCount: store.state.comments.length,
        activeStoriesCount: store.state.stories.length,
        tipsCount: store.state.tips.length,
        restrictedUsersCount: restrictedUsers.length,
      },
      recentPosts: store.state.posts.slice(0, 40).map((p) => ({
        id: p.id,
        authorUsername: p.authorUsername,
        content: p.content,
        visibility: p.visibility,
        likesCount: p.likes.length,
        commentsCount: store.state.comments.filter((c) => c.postId === p.id).length,
        tipsTotalTry: p.tipsTotalTry,
        shadowRestricted: Boolean(service.getAccount(p.authorUsername)?.socialShadowRestricted),
        createdAt: p.createdAt,
      })),
      activeStories: store.state.stories.slice(0, 30).map((s) => ({
        id: s.id,
        authorUsername: s.authorUsername,
        caption: s.caption || 'Medya Hikayesi',
        visibility: s.visibility,
        viewersCount: s.viewers.length,
        expiresAt: s.expiresAt,
      })),
      restrictedUsers,
    });
  });

  app.delete('/api/admin/social/posts/:postId', requireAdminPermission('manage_reports'), (req: Request, res: Response) => {
    const admin = (req as AuthenticatedRequest).authUser!;
    const idx = store.state.posts.findIndex((p) => p.id === req.params.postId);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Gönderi bulunamadı.' });
    const post = store.state.posts[idx];
    store.state.posts.splice(idx, 1);
    store.state.comments = store.state.comments.filter((c) => c.postId !== post.id);
    store.save();
    addAuditLog?.(
      'ADMIN_SOSYAL_GONDERI_SILINDI',
      `${admin.username}, @${post.authorUsername} kullanıcısının gönderisini (${post.id}) kaldırdı.`,
      'warn'
    );
    return res.json({ ok: true });
  });

  app.delete('/api/admin/social/stories/:storyId', requireAdminPermission('manage_reports'), (req: Request, res: Response) => {
    const admin = (req as AuthenticatedRequest).authUser!;
    const idx = store.state.stories.findIndex((s) => s.id === req.params.storyId);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Hikaye bulunamadı.' });
    const story = store.state.stories[idx];
    store.state.stories.splice(idx, 1);
    store.save();
    addAuditLog?.(
      'ADMIN_SOSYAL_HIKAYE_SILINDI',
      `${admin.username}, @${story.authorUsername} kullanıcısının hikayesini (${story.id}) kaldırdı.`,
      'warn'
    );
    return res.json({ ok: true });
  });

  app.post(
    '/api/admin/social/users/:username/restrict',
    requireAdminPermission('manage_users_moderation'),
    json32,
    validateBody(adminSocialRestrictSchema),
    (req: Request, res: Response) => {
      const admin = (req as AuthenticatedRequest).authUser!;
      const targetAcc = service.getAccount(String(req.params.username || ''));
      if (!targetAcc) return res.status(404).json({ ok: false, error: 'Kullanıcı bulunamadı.' });
      const { restricted } = req.body as { restricted: boolean };
      targetAcc.socialShadowRestricted = Boolean(restricted);
      saveAccounts(registeredAccounts);
      addAuditLog?.(
        'ADMIN_SOSYAL_KISITLAMA',
        `${admin.username}, @${targetAcc.username} sosyal gölge kısıtını ${restricted ? 'AÇTI' : 'KALDIRDI'}.`,
        'warn'
      );
      return res.json({
        ok: true,
        username: targetAcc.username,
        socialShadowRestricted: Boolean(targetAcc.socialShadowRestricted),
      });
    }
  );
}
