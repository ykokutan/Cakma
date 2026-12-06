import React, { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { authFetch } from '../../../utils/authFetch';
import { downloadTextFile } from '../../../utils/adminHelpers';
import type { AdminDashboardData, RequestAdminDialogFn } from '../adminTypes';
import type { AdminSystemFormController } from '../useAdminSystemForm';
import { AdminMaintenanceCard } from '../AdminMaintenanceCard';
import { WorkspaceCard } from '../../ui/WorkspaceShell';

interface SystemBackupAndIntegrationsSectionProps {
  adminData: AdminDashboardData | null;
  currentServerHost: string;
  form: AdminSystemFormController;
  canManageBackups: boolean;
  onExportFullBackup: () => void;
  onRestoreFullBackup: (bundle: unknown) => void;
  onTriggerBackupNow: () => void;
  onRestoreScheduledBackup: (filename: string) => void;
  onDeleteScheduledBackup: (filename: string) => void;
  onTestWebhook: () => void;
  onRequestDialog: RequestAdminDialogFn;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const SystemBackupAndIntegrationsSection: React.FC<
  SystemBackupAndIntegrationsSectionProps
> = ({
  adminData,
  currentServerHost,
  form,
  canManageBackups,
  onExportFullBackup,
  onRestoreFullBackup,
  onTriggerBackupNow,
  onRestoreScheduledBackup,
  onDeleteScheduledBackup,
  onTestWebhook,
  onRequestDialog,
  onNotify,
}) => {
  const { fields, setIsSystemDirty } = form;
  const [showS3Secret, setShowS3Secret] = useState(false);
  const [scheduledBackupBusy, setScheduledBackupBusy] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadScheduledBackup = async (filename: string) => {
    setScheduledBackupBusy(`dl:${filename}`);
    try {
      const resp = await authFetch(
        currentServerHost,
        `/api/admin/backups/${encodeURIComponent(filename)}/download`
      );
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        onNotify('error', err?.error || 'Yedek dosyası indirilemedi.');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify('success', `Yedek indirildi: ${filename}`);
    } catch {
      onNotify('error', 'Yedek indirme sırasında bağlantı hatası oluştu.');
    } finally {
      setScheduledBackupBusy(null);
    }
  };

  const handlePushScheduledToS3 = async (filename: string) => {
    setScheduledBackupBusy(`s3:${filename}`);
    try {
      const resp = await authFetch(
        currentServerHost,
        `/api/admin/backups/${encodeURIComponent(filename)}/push-remote`,
        { method: 'POST' }
      );
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        onNotify('error', data?.error || 'S3/R2 bulutuna gönderilemedi.');
        return;
      }
      onNotify('success', `Yedek S3/R2 deposuna gönderildi: ${data.key || filename}`);
    } catch {
      onNotify('error', 'Bulut gönderimi sırasında bağlantı hatası oluştu.');
    } finally {
      setScheduledBackupBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <WorkspaceCard
        title="Otomatik Yedekleme Zamanlayıcısı"
        subtitle="Belirlenen aralıklarla sunucu üzerinde otomatik JSON yedeği oluşturur."
        headerRight={
          <button
            type="button"
            disabled={!canManageBackups}
            onClick={() => {
              fields.setSysAutoBackupEnabled(!fields.sysAutoBackupEnabled);
              setIsSystemDirty(true);
            }}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-40 ${
              fields.sysAutoBackupEnabled ? 'bg-emerald-500' : 'bg-white/15'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                fields.sysAutoBackupEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">Yedekleme Aralığı (Saat)</label>
              <select
                value={fields.sysAutoBackupHours}
                onChange={(e) => {
                  fields.setSysAutoBackupHours(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              >
                <option value={6}>6 Saatte Bir</option>
                <option value={12}>12 Saatte Bir</option>
                <option value={24}>24 Saatte Bir (Günlük)</option>
                <option value={48}>48 Saatte Bir</option>
                <option value={168}>Haftalık</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">Saklanacak Maks. Yedek</label>
              <input
                type="number"
                min={1}
                max={50}
                value={fields.sysMaxBackups}
                onChange={(e) => {
                  fields.setSysMaxBackups(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="button"
              disabled={!canManageBackups}
              onClick={() => onTriggerBackupNow()}
              className="px-3 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 disabled:opacity-40 border border-teal-500/30 text-teal-200 text-xs font-bold transition"
            >
              Şimdi Sunucu Yedeği Al
            </button>
          </div>

          {(adminData?.scheduledBackups || []).length > 0 && (
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {(adminData?.scheduledBackups || []).map((bk) => (
                <div
                  key={bk.filename}
                  className="p-2.5 rounded-xl bg-black/30 border border-white/5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-white/85 truncate">{bk.filename}</span>
                    <span className="text-[10px] text-amber-300 ml-2">{(bk.bytes / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={scheduledBackupBusy !== null || !canManageBackups}
                      onClick={() => void handleDownloadScheduledBackup(bk.filename)}
                      className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 text-[10px] font-bold transition disabled:opacity-40"
                    >
                      {scheduledBackupBusy === `dl:${bk.filename}` ? '...' : 'İndir'}
                    </button>
                    <button
                      type="button"
                      disabled={scheduledBackupBusy !== null || !canManageBackups}
                      onClick={() => void handlePushScheduledToS3(bk.filename)}
                      className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-[10px] font-bold transition disabled:opacity-40"
                    >
                      {scheduledBackupBusy === `s3:${bk.filename}` ? '...' : "S3'e Gönder"}
                    </button>
                    <button
                      type="button"
                      disabled={!canManageBackups}
                      onClick={() =>
                        onRequestDialog({
                          type: 'confirm',
                          title: 'Zamanlanmış Yedeği Geri Yükle',
                          description: `"${bk.filename}" yedeğini geri yüklemek istediğinize emin misiniz?`,
                          confirmLabel: 'Geri Yükle',
                          tone: 'amber',
                          onConfirm: () => onRestoreScheduledBackup(bk.filename),
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[10px] font-bold transition disabled:opacity-40"
                    >
                      Geri Yükle
                    </button>
                    <button
                      type="button"
                      disabled={!canManageBackups}
                      onClick={() =>
                        onRequestDialog({
                          type: 'confirm',
                          title: 'Yedeği Sil',
                          description: `"${bk.filename}" yedek dosyasını silmek istediğinize emin misiniz?`,
                          confirmLabel: 'Sil',
                          tone: 'danger',
                          onConfirm: () => onDeleteScheduledBackup(bk.filename),
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] font-bold transition disabled:opacity-40"
                    >
                      Sil
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title="S3 / Cloudflare R2 / MinIO Bulut Yedekleme"
        subtitle="SQLite ve JSON yedeklerini AWS SigV4 ile uzak S3 uyumlu nesne depolamaya gönderir."
        headerRight={
          <button
            type="button"
            onClick={() => {
              fields.setSysBackupS3Enabled(!fields.sysBackupS3Enabled);
              setIsSystemDirty(true);
            }}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              fields.sysBackupS3Enabled ? 'bg-emerald-500' : 'bg-white/15'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                fields.sysBackupS3Enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-white/50 mb-1">S3 / R2 Endpoint URL</label>
            <input
              type="url"
              value={fields.sysBackupS3Endpoint}
              onChange={(e) => {
                fields.setSysBackupS3Endpoint(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="https://<account-id>.r2.cloudflarestorage.com"
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">Bucket Adı</label>
              <input
                type="text"
                value={fields.sysBackupS3Bucket}
                onChange={(e) => {
                  fields.setSysBackupS3Bucket(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="cakma-backups"
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">Region</label>
              <input
                type="text"
                value={fields.sysBackupS3Region}
                onChange={(e) => {
                  fields.setSysBackupS3Region(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="auto"
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/50 mb-1">Access Key ID</label>
            <input
              type="text"
              value={fields.sysBackupS3AccessKey}
              onChange={(e) => {
                fields.setSysBackupS3AccessKey(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="AKIA..."
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/50 mb-1">
              Secret Access Key {adminData?.systemConfig?.hasBackupS3SecretKey ? '(Kayıtlı)' : ''}
            </label>
            <div className="flex gap-1.5">
              <input
                type={showS3Secret ? 'text' : 'password'}
                value={fields.sysBackupS3SecretKey}
                onChange={(e) => {
                  fields.setSysBackupS3SecretKey(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="Secret key"
                className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => setShowS3Secret((v) => !v)}
                className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/70"
              >
                {showS3Secret ? 'Gizle' : 'Göster'}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/50 mb-1">Nesne Ön Eki (Prefix)</label>
            <input
              type="text"
              value={fields.sysBackupS3Prefix}
              onChange={(e) => {
                fields.setSysBackupS3Prefix(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="cakma-backups/"
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-black/25 border border-white/10 cursor-pointer select-none text-xs text-white/85 w-full">
              <input
                type="checkbox"
                checked={fields.sysBackupS3AutoPush}
                onChange={(e) => {
                  fields.setSysBackupS3AutoPush(e.target.checked);
                  setIsSystemDirty(true);
                }}
                className="rounded border-white/20 bg-black/40 text-emerald-500"
              />
              <span>Yeni yedek alındığında S3&apos;e otomatik gönder</span>
            </label>
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title="Harici Webhook Uyarıları"
        subtitle="Kritik olaylarda Discord / Telegram / HTTP Webhook adresine anlık bildirim gönderir."
        headerRight={
          <button
            type="button"
            onClick={() => onTestWebhook()}
            className="px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-indigo-200 text-[11px] font-bold transition shrink-0"
          >
            Test Gönder
          </button>
        }
      >
        <div className="space-y-3">
          <input
            type="url"
            value={fields.sysWebhookUrl}
            onChange={(e) => {
              fields.setSysWebhookUrl(e.target.value);
              setIsSystemDirty(true);
            }}
            placeholder="https://discord.com/api/webhooks/..."
            className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              { key: 'security', label: 'Güvenlik / Brute-Force' },
              { key: 'bans', label: 'Kullanıcı & IP Ban' },
              { key: 'dedicated', label: 'Dedicated Olayları' },
              { key: 'backups', label: 'Yedekleme İşlemleri' },
            ].map((ev) => (
              <label
                key={ev.key}
                className="flex items-center gap-2 p-2 rounded-xl bg-black/25 border border-white/5 cursor-pointer select-none text-[11px] text-white/80"
              >
                <input
                  type="checkbox"
                  checked={Boolean((fields.sysWebhookEvents as Record<string, boolean>)[ev.key])}
                  onChange={(e) => {
                    fields.setSysWebhookEvents((prev) => ({ ...prev, [ev.key]: e.target.checked }));
                    setIsSystemDirty(true);
                  }}
                  className="rounded border-white/20 bg-black/40 text-indigo-500"
                />
                <span>{ev.label}</span>
              </label>
            ))}
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard title="Manuel Dışa Aktarma & Tam Geri Yükleme">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `cakma-system-backup-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(
                  {
                    exportedAt: new Date().toISOString(),
                    stats: adminData?.stats,
                    systemConfig: adminData?.systemConfig,
                    storeSettings: adminData?.storeSettings,
                    serversCount: adminData?.servers?.length || 0,
                    usersCount: adminData?.registeredUsers?.length || 0,
                    auditLogs: adminData?.auditLogs || [],
                  },
                  null,
                  2
                ),
                'application/json'
              )
            }
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white text-xs font-semibold flex items-center gap-2 transition"
          >
            <Download className="w-3.5 h-3.5 text-teal-400" />
            Özet JSON
          </button>

          <button
            type="button"
            disabled={!canManageBackups}
            onClick={() => onExportFullBackup()}
            className="px-3.5 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 disabled:opacity-40 border border-teal-500/30 text-teal-200 text-xs font-semibold flex items-center gap-2 transition"
          >
            <Download className="w-3.5 h-3.5 text-teal-300" />
            Tam Veri Yedeği İndir
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                const text = await file.text();
                const parsed = JSON.parse(text);
                onRequestDialog({
                  type: 'confirm',
                  title: 'Tam Yedekten Geri Yükle',
                  description: `"${file.name}" yedeğini geri yüklemek istediğinize emin misiniz? Mevcut verilerin üzerine yazılacaktır.`,
                  confirmLabel: 'Üzerine Yaz ve Yükle',
                  tone: 'danger',
                  onConfirm: () => onRestoreFullBackup(parsed),
                });
              } catch {
                onNotify('error', 'Geçersiz JSON yedek dosyası.');
              }
            }}
          />
          <button
            type="button"
            disabled={!canManageBackups}
            onClick={() => restoreInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 border border-amber-500/30 text-amber-200 text-xs font-semibold transition"
          >
            Yedekten Geri Yükle
          </button>
        </div>
      </WorkspaceCard>

      <AdminMaintenanceCard
        currentServerHost={currentServerHost}
        onRequestDialog={onRequestDialog}
        onNotify={onNotify}
      />
    </div>
  );
};
