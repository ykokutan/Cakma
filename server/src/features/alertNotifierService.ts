import type { Express, RequestHandler, Response } from 'express';
import type { WatchdogAlert } from './healthWatchdog.js';
import type { SystemConfig } from '../storage.js';
import type { AdminPermission } from '../utils/adminPermissions.js';
import { dispatchWebhookWithRetry, type WebhookDlqStore } from './webhookDlqService.js';

export const ALERT_COOLDOWN_MS = 5 * 60 * 1000;

export function formatAlertMessage(alert: WatchdogAlert, serverLabel = 'Çakma'): string {
  const icon = alert.level === 'warn' ? '⚠️' : 'ℹ️';
  return `${icon} [${serverLabel}] (${alert.code}) ${alert.message}`;
}

export class AlertNotifierService {
  private readonly lastSentByKey = new Map<string, number>();
  private readonly fetchImpl: typeof fetch;
  private readonly cooldownMs: number;
  private readonly skipDnsCheck: boolean;
  private dlqStore?: WebhookDlqStore;

  constructor(opts?: {
    fetchImpl?: typeof fetch;
    cooldownMs?: number;
    skipDnsCheck?: boolean;
    dlqStore?: WebhookDlqStore;
  }) {
    this.fetchImpl = opts?.fetchImpl || fetch;
    this.cooldownMs = opts?.cooldownMs ?? ALERT_COOLDOWN_MS;
    this.skipDnsCheck = Boolean(opts?.skipDnsCheck);
    this.dlqStore = opts?.dlqStore;
  }

  attachDlqStore(dlqStore: WebhookDlqStore): void {
    this.dlqStore = dlqStore;
  }

  async notify(
    alert: WatchdogAlert,
    cfg: Pick<SystemConfig, 'alertWebhookUrl' | 'alertTelegramBotToken' | 'alertTelegramChatId'>,
    opts?: { bypassCooldown?: boolean; nowMs?: number }
  ): Promise<{ webhookSent: boolean; telegramSent: boolean; skippedCooldown?: boolean }> {
    const nowMs = opts?.nowMs ?? Date.now();
    const dedupKey = `${alert.code}:${alert.level}`;
    if (!opts?.bypassCooldown) {
      const prev = this.lastSentByKey.get(dedupKey) || 0;
      if (nowMs - prev < this.cooldownMs) {
        return { webhookSent: false, telegramSent: false, skippedCooldown: true };
      }
    }

    const webhookUrl = (cfg.alertWebhookUrl || '').trim();
    const botToken = (cfg.alertTelegramBotToken || '').trim();
    const chatId = (cfg.alertTelegramChatId || '').trim();

    let webhookSent = false;
    let telegramSent = false;

    if (webhookUrl) {
      const outcome = await dispatchWebhookWithRetry({
        source: `watchdog:${alert.code}`,
        url: webhookUrl,
        payload: {
          source: 'cakma-watchdog',
          alert,
          text: formatAlertMessage(alert),
          sentAt: new Date(nowMs).toISOString(),
        },
        maxAttempts: 2,
        baseDelayMs: 50,
        fetchImpl: this.fetchImpl,
        skipDnsCheck: this.skipDnsCheck,
        dlqStore: this.dlqStore,
      });
      webhookSent = outcome.ok;
    }

    if (botToken && chatId) {
      try {
        const tgUrl = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
        const res = await this.fetchImpl(tgUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: formatAlertMessage(alert),
          }),
        });
        telegramSent = res.ok;
      } catch {
        telegramSent = false;
      }
    }

    if (webhookSent || telegramSent) {
      this.lastSentByKey.set(dedupKey, nowMs);
    }
    return { webhookSent, telegramSent };
  }
}

export function registerAlertNotifierRoutes(
  app: Express,
  deps: {
    notifier: AlertNotifierService;
    getSystemConfig: () => SystemConfig;
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  }
): void {
  app.post(
    '/api/admin/alerts/test',
    deps.requireAdminPermission('manage_system_config'),
    async (_req, res: Response) => {
      const cfg = deps.getSystemConfig();
      const hasWebhook = Boolean((cfg.alertWebhookUrl || '').trim());
      const hasTelegram = Boolean(
        (cfg.alertTelegramBotToken || '').trim() && (cfg.alertTelegramChatId || '').trim()
      );
      if (!hasWebhook && !hasTelegram) {
        return res.status(400).json({
          ok: false,
          error: 'Önce Yönetici Alarm Webhook URL veya Telegram Bot bilgilerini kaydedin.',
        });
      }

      const testAlert: WatchdogAlert = {
        ts: new Date().toISOString(),
        level: 'info',
        code: 'WAL_CHECKPOINT',
        message: 'Çakma Proaktif İzleme test alarmı başarıyla tetiklendi.',
      };
      const outcome = await deps.notifier.notify(testAlert, cfg, { bypassCooldown: true });
      deps.addAuditLog(
        'PROAKTIF_ALARM_TESTI',
        `Test alarmı sonucu: Webhook=${outcome.webhookSent}, Telegram=${outcome.telegramSent}`,
        'info'
      );
      return res.json({ ok: outcome.webhookSent || outcome.telegramSent, ...outcome });
    }
  );
}
