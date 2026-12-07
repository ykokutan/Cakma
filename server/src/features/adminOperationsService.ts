import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, RequestHandler } from 'express';
import type { SystemConfig } from '../storage.js';
import type { AuditLog } from '../types.js';
import type { AdminPermission } from '../utils/adminPermissions.js';

const SENSITIVE_KEY_PATTERN = /(pass|secret|apikey|api_key|credential|token)/i;

export interface ConfigChangeEntry {
  key: string;
  before: string;
  after: string;
}

export interface SystemConfigRevisionSummary {
  id: string;
  createdAt: string;
  author: string;
  summary: string;
  changedKeys: string[];
  changes: ConfigChangeEntry[];
}

export interface StoredSystemConfigRevision extends SystemConfigRevisionSummary {
  snapshot: SystemConfig;
}

export type ReadinessCheckStatus = 'pass' | 'warn' | 'fail';

export interface SystemReadinessCheck {
  id: string;
  label: string;
  status: ReadinessCheckStatus;
  detail: string;
  targetSection: 'general' | 'security' | 'email' | 'media' | 'backup';
}

export interface SystemReadinessReport {
  score: number;
  status: 'healthy' | 'warning' | 'critical';
  checkedAt: string;
  checks: SystemReadinessCheck[];
}

export function isSensitiveConfigKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key);
}

export function maskSensitiveConfigValue(key: string, value: unknown): string {
  if (value === undefined || value === null || value === '') {
    return '(boş)';
  }
  if (isSensitiveConfigKey(key)) {
    return '***';
  }
  if (typeof value === 'boolean') {
    return value ? 'Açık' : 'Kapalı';
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? `[${value.length} öğe]` : '(boş liste)';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value).slice(0, 120);
  }
  return String(value).slice(0, 120);
}

function stableComparable(key: string, val: unknown): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val) || typeof val === 'object') {
    return JSON.stringify(val);
  }
  if (isSensitiveConfigKey(key)) {
    return String(val);
  }
  return String(val);
}

export function computeConfigChanges(
  prevCfg: Partial<SystemConfig>,
  nextCfg: Partial<SystemConfig>
): ConfigChangeEntry[] {
  const keys = new Set<string>([
    ...Object.keys(prevCfg || {}),
    ...Object.keys(nextCfg || {}),
  ]);
  const changes: ConfigChangeEntry[] = [];
  for (const key of keys) {
    if (key === 'pinnedBanner' || key === 'registrationInvites') continue;
    const prevVal = (prevCfg as Record<string, unknown>)[key];
    const nextVal = (nextCfg as Record<string, unknown>)[key];
    if (stableComparable(key, prevVal) === stableComparable(key, nextVal)) continue;
    changes.push({
      key,
      before: maskSensitiveConfigValue(key, prevVal),
      after: maskSensitiveConfigValue(key, nextVal),
    });
  }
  return changes;
}

export class ConfigRevisionStore {
  private readonly filePath: string;
  private readonly maxRevisions: number;

  constructor(filePath: string, maxRevisions = 15) {
    this.filePath = filePath;
    this.maxRevisions = maxRevisions;
  }

  private readAll(): StoredSystemConfigRevision[] {
    try {
      if (!fs.existsSync(this.filePath)) return [];
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeAll(items: StoredSystemConfigRevision[]): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tempPath = `${this.filePath}.tmp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    fs.writeFileSync(tempPath, JSON.stringify(items.slice(0, this.maxRevisions), null, 2), 'utf-8');
    fs.renameSync(tempPath, this.filePath);
  }

  recordRevision(params: {
    author: string;
    summary?: string;
    prevConfig: SystemConfig;
    nextConfig: SystemConfig;
  }): SystemConfigRevisionSummary | null {
    const changes = computeConfigChanges(params.prevConfig, params.nextConfig);
    if (changes.length === 0) return null;

    const revision: StoredSystemConfigRevision = {
      id: `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: new Date().toISOString(),
      author: params.author || 'system',
      summary:
        params.summary ||
        `${changes.length} sistem ayarı güncellendi (${changes.slice(0, 3).map((c) => c.key).join(', ')})`,
      changedKeys: changes.map((c) => c.key),
      changes,
      snapshot: JSON.parse(JSON.stringify(params.nextConfig)) as SystemConfig,
    };

    const existing = this.readAll();
    const updated = [revision, ...existing].slice(0, this.maxRevisions);
    this.writeAll(updated);

    const { snapshot: _omit, ...publicSummary } = revision;
    return publicSummary;
  }

  listRevisions(): SystemConfigRevisionSummary[] {
    return this.readAll().map(({ snapshot: _omit, ...summary }) => summary);
  }

  getRevisionSnapshot(id: string): SystemConfig | null {
    const target = this.readAll().find((rev) => rev.id === id);
    if (!target || !target.snapshot) return null;
    return JSON.parse(JSON.stringify(target.snapshot)) as SystemConfig;
  }
}

export function computeSystemReadiness(
  cfg: SystemConfig,
  ctx: {
    storageEngine: string;
    adminsWithout2faCount: number;
    effectiveLiveKit?: { enabled: boolean; url: string; apiKey: string; apiSecret: string };
    effectiveTurnUrl?: string;
  }
): SystemReadinessReport {
  const effectiveMailRelayUrl = (cfg.mailRelayUrl || process.env.MAIL_RELAY_URL || '').trim();
  const effectiveSmtpHost = (cfg.smtpHost || process.env.SMTP_HOST || '').trim();
  const effectiveSmtpPort = cfg.smtpPort || Number(process.env.SMTP_PORT) || 587;
  const hasMail = Boolean((effectiveSmtpHost && effectiveSmtpPort) || effectiveMailRelayUrl);

  const effectiveSfuEnabled =
    ctx.effectiveLiveKit !== undefined ? ctx.effectiveLiveKit.enabled : cfg.sfuEnabled !== false;
  const effectiveLiveKitUrl = (
    ctx.effectiveLiveKit?.url ||
    cfg.livekitUrl ||
    process.env.LIVEKIT_URL ||
    'http://127.0.0.1:7880'
  ).trim();
  const effectiveLiveKitKey = (
    ctx.effectiveLiveKit?.apiKey ??
    ((cfg.livekitApiKey || '').trim() || (process.env.LIVEKIT_API_KEY || '').trim())
  ).trim();
  const effectiveLiveKitSecret = (
    ctx.effectiveLiveKit?.apiSecret ??
    ((cfg.livekitApiSecret || '').trim() || (process.env.LIVEKIT_API_SECRET || '').trim())
  ).trim();
  const sfuConfigured = !effectiveSfuEnabled || Boolean(effectiveLiveKitUrl && effectiveLiveKitKey && effectiveLiveKitSecret);

  const effectiveTurnUrl = (
    ctx.effectiveTurnUrl ??
    ((cfg.turnUrl || '').trim() || (process.env.TURN_URL || '').trim())
  ).trim();
  const effectiveTurnSecret = ((cfg.turnSecret || '').trim() || (process.env.TURN_SECRET || '').trim());
  const hasTurn = Boolean(effectiveTurnUrl);
  const hasBackups = Boolean(cfg.autoBackupEnabled || cfg.backupS3Enabled);

  const checks: SystemReadinessCheck[] = [
    {
      id: 'smtp',
      label: 'E-posta / SMTP veya Mail Relay',
      status: hasMail ? 'pass' : 'warn',
      detail: hasMail
        ? effectiveMailRelayUrl
          ? 'HTTP Mail Relay aktif yapılandırıldı.'
          : `SMTP sunucusu (${effectiveSmtpHost}:${effectiveSmtpPort}) hazır.`
        : 'SMTP veya Mail Relay ayarlanmamış; şifre sıfırlama ve e-posta doğrulama çalışmaz.',
      targetSection: 'email',
    },
    {
      id: 'livekit',
      label: 'LiveKit SFU Medya Altyapısı',
      status: !effectiveSfuEnabled ? 'pass' : sfuConfigured ? 'pass' : 'fail',
      detail: !effectiveSfuEnabled
        ? 'Küçük odalar için P2P WebRTC aktif (SFU kapalı).'
        : sfuConfigured
        ? `LiveKit SFU hazır (${effectiveLiveKitUrl}).`
        : 'SFU etkin fakat LiveKit URL, API Key veya Secret eksik!',
      targetSection: 'media',
    },
    {
      id: 'turn',
      label: 'TURN NAT Geçiş Sunucusu',
      status: hasTurn ? 'pass' : 'warn',
      detail: hasTurn
        ? effectiveTurnSecret
          ? `Süreli HMAC-SHA1 Coturn TURN aktif (${effectiveTurnUrl}).`
          : `TURN aktarma yapılandırıldı (${effectiveTurnUrl}).`
        : 'Özel TURN sunucusu tanımlı değil; sıkı NAT arkasındaki kullanıcılar seste zorlanabilir.',
      targetSection: 'media',
    },
    {
      id: 'backups',
      label: 'Otomatik / Bulut Yedekleme',
      status: hasBackups ? 'pass' : 'warn',
      detail: hasBackups
        ? 'Planlı veya S3/R2 uzak yedekleme etkin.'
        : 'Otomatik yedekleme kapalı; veri kaybına karşı zamanlı yedek açılması önerilir.',
      targetSection: 'backup',
    },
    {
      id: 'admin2fa',
      label: 'Yönetici 2FA Zorunluluğu',
      status: ctx.adminsWithout2faCount === 0 && cfg.requireAdmin2FA ? 'pass' : ctx.adminsWithout2faCount > 0 && cfg.requireAdmin2FA ? 'fail' : 'warn',
      detail:
        ctx.adminsWithout2faCount === 0
          ? 'Tüm yöneticilerde 2FA doğrulaması aktif.'
          : `${ctx.adminsWithout2faCount} yönetici hesabında 2FA henüz etkin değil.`,
      targetSection: 'security',
    },
    {
      id: 'passwordPolicy',
      label: 'Güçlü Parola Politikası',
      status: cfg.requireStrongPasswords ? 'pass' : 'warn',
      detail: cfg.requireStrongPasswords
        ? 'Yeni kayıtlarda güçlü parola kuralları uygulanıyor.'
        : 'Güçlü parola politikası devre dışı.',
      targetSection: 'security',
    },
    {
      id: 'maintenance',
      label: 'Erişilebilirlik & Bakım Modu',
      status: cfg.maintenanceMode ? 'warn' : 'pass',
      detail: cfg.maintenanceMode
        ? 'Sistem şu anda Bakım Modunda (yalnızca yöneticiler bağlanabilir).'
        : 'Sistem tüm kullanıcılar için normal erişime açık.',
      targetSection: 'general',
    },
    {
      id: 'storage',
      label: 'Veritabanı Depolama Motoru',
      status: ctx.storageEngine ? 'pass' : 'fail',
      detail: `Aktif depolama motoru: ${ctx.storageEngine || 'bilinmiyor'}`,
      targetSection: 'backup',
    },
  ];

  const points = checks.reduce((sum, item) => {
    if (item.status === 'pass') return sum + 1;
    if (item.status === 'warn') return sum + 0.5;
    return sum;
  }, 0);
  const score = Math.round((points / checks.length) * 100);
  const hasFail = checks.some((c) => c.status === 'fail');
  const status: SystemReadinessReport['status'] = hasFail || score < 55 ? 'critical' : score < 85 ? 'warning' : 'healthy';

  return {
    score,
    status,
    checkedAt: new Date().toISOString(),
    checks,
  };
}

export function registerAdminOperationsRoutes(
  app: Express,
  deps: {
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
    revisionStore: ConfigRevisionStore;
    getSystemConfig: () => SystemConfig;
    setSystemConfig: (cfg: SystemConfig) => void;
    saveSystemConfig: (cfg: SystemConfig) => void;
    getStorageEngineInfo: () => { engine: string };
    getAdminsWithout2faCount: () => number;
    getAuditLogs: () => AuditLog[];
    addAuditLog: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
    emitToAdmins: (event: string, payload: unknown) => void;
    getEffectiveLiveKitConfig?: () => { enabled: boolean; url: string; apiKey: string; apiSecret: string };
    getEffectiveTurnUrl?: () => string;
  }
): void {
  app.get('/api/admin/readiness', deps.requireAdminPermission('view_overview'), (_req, res) => {
    const report = computeSystemReadiness(deps.getSystemConfig(), {
      storageEngine: deps.getStorageEngineInfo().engine,
      adminsWithout2faCount: deps.getAdminsWithout2faCount(),
      effectiveLiveKit: deps.getEffectiveLiveKitConfig ? deps.getEffectiveLiveKitConfig() : undefined,
      effectiveTurnUrl: deps.getEffectiveTurnUrl ? deps.getEffectiveTurnUrl() : undefined,
    });
    res.json({ ok: true, report });
  });

  app.get('/api/admin/config-revisions', deps.requireAdminPermission('view_overview'), (_req, res) => {
    res.json({ ok: true, revisions: deps.revisionStore.listRevisions() });
  });

  app.post('/api/admin/config-revisions/:id/rollback', deps.requireAdminPermission('manage_system_config'), (req, res) => {
    const revId = String(req.params.id || '').trim();
    const targetSnapshot = deps.revisionStore.getRevisionSnapshot(revId);
    if (!targetSnapshot) {
      res.status(404).json({ ok: false, error: 'İstenen yapılandırma revizyonu bulunamadı.' });
      return;
    }

    const prevConfig = JSON.parse(JSON.stringify(deps.getSystemConfig())) as SystemConfig;
    const restoredConfig: SystemConfig = {
      ...prevConfig,
      ...targetSnapshot,
      pinnedBanner: prevConfig.pinnedBanner,
      registrationInvites: prevConfig.registrationInvites,
    };

    deps.setSystemConfig(restoredConfig);
    deps.saveSystemConfig(restoredConfig);

    const authUsername = (req as { authUser?: { username?: string } }).authUser?.username || 'admin';
    deps.revisionStore.recordRevision({
      author: authUsername,
      summary: `Revizyon geri yükleme (${revId})`,
      prevConfig,
      nextConfig: restoredConfig,
    });

    deps.addAuditLog(
      'YAPILANDIRMA_GERI_YUKLENDI',
      `${authUsername}, sistem yapılandırmasını "${revId}" revizyonuna geri döndürdü.`,
      'warn'
    );
    deps.emitToAdmins('admin_config_revisions_updated', deps.revisionStore.listRevisions());
    deps.emitToAdmins('admin_system_config_rolled_back', { revId, by: authUsername });

    res.json({
      ok: true,
      revisions: deps.revisionStore.listRevisions(),
    });
  });

  app.get('/api/admin/live-logs', deps.requireAdminPermission('view_audit_logs'), (_req, res) => {
    res.json({
      ok: true,
      logs: deps.getAuditLogs().slice(0, 100),
    });
  });
}
