import React, { useState } from 'react';
import type { AdminDashboardData } from '../adminTypes';
import type { AdminSystemFormController } from '../useAdminSystemForm';
import { WorkspaceCard, WorkspaceStatusBadge } from '../../ui/WorkspaceShell';
import { authFetch, getStoredServerHost } from '../../../utils/authFetch';

interface SystemSecuritySectionProps {
  adminData: AdminDashboardData | null;
  form: AdminSystemFormController;
  fetchAdminData: () => void;
  onBanIp: (ip: string, reason?: string, durationMinutes?: number) => void;
  onUnbanIp: (ip: string) => void;
}

export const SystemSecuritySection: React.FC<SystemSecuritySectionProps> = ({
  adminData,
  form,
  fetchAdminData,
  onBanIp,
  onUnbanIp,
}) => {
  const { fields, setIsSystemDirty } = form;
  const [ipBanInput, setIpBanInput] = useState('');
  const [ipBanReason, setIpBanReason] = useState('Şüpheli trafik / kural ihlali');
  const [ipBanDuration, setIpBanDuration] = useState(0);
  const [showSteamKey, setShowSteamKey] = useState(false);
  const [showGithubSecret, setShowGithubSecret] = useState(false);
  const [showGoogleSecret, setShowGoogleSecret] = useState(false);
  const [alertTestStatus, setAlertTestStatus] = useState<string | null>(null);

  const handleTestProactiveAlert = async () => {
    setAlertTestStatus('Gönderiliyor...');
    try {
      const res = await authFetch(getStoredServerHost(), '/api/admin/alerts/test', {
        method: 'POST',
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; webhookSent?: boolean; telegramSent?: boolean };
      if (!res.ok || !json.ok) {
        setAlertTestStatus(json.error || 'Alarm gönderilemedi.');
        return;
      }
      setAlertTestStatus(`Gönderildi (Webhook=${Boolean(json.webhookSent)}, Telegram=${Boolean(json.telegramSent)})`);
    } catch {
      setAlertTestStatus('Bağlantı hatası oluştu.');
    }
  };

  return (
    <div className="space-y-5">
      {adminData?.securityAudit && (
        <WorkspaceCard
          title="Güvenlik Denetimi & Skoru"
          subtitle="Sunucu yapılandırması ve yönetici hesapları canlı olarak taranır."
          tone={adminData.securityAudit.score >= 80 ? 'emerald' : 'amber'}
          headerRight={
            <div className="flex items-center gap-2">
              <WorkspaceStatusBadge
                text={`Skor: ${adminData.securityAudit.score} / 100`}
                tone={
                  adminData.securityAudit.score >= 80
                    ? 'emerald'
                    : adminData.securityAudit.score >= 55
                    ? 'amber'
                    : 'rose'
                }
              />
              <button
                type="button"
                onClick={() => fetchAdminData()}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white/80 transition"
              >
                Yeniden Tara
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {adminData.securityAudit.checks.map((chk) => (
              <div
                key={chk.id}
                className="p-2.5 rounded-xl bg-black/25 border border-white/[0.06] flex items-start gap-2.5"
              >
                <span
                  className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                    chk.status === 'pass'
                      ? 'bg-emerald-400'
                      : chk.status === 'warn'
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{chk.label}</div>
                  <div className="text-[11px] text-white/50 leading-snug">{chk.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </WorkspaceCard>
      )}

      <WorkspaceCard title="Brute-Force Koruması & Global Anti-Spam" tone="rose">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1.5">
                Maks. Hatalı Giriş Denemesi
              </label>
              <input
                type="number"
                min={3}
                max={20}
                value={fields.sysMaxLoginAttempts}
                onChange={(e) => {
                  fields.setSysMaxLoginAttempts(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1.5">IP Kilitleme Süresi (dk)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={fields.sysLockoutMins}
                onChange={(e) => {
                  fields.setSysLockoutMins(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <div className="text-sm font-semibold text-white">Global Harici Link Engeli</div>
              <div className="text-xs text-white/45">
                Tüm sunucularda standart kullanıcıların URL paylaşmasını engeller.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                fields.setSysGlobalBlockLinks(!fields.sysGlobalBlockLinks);
                setIsSystemDirty(true);
              }}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                fields.sysGlobalBlockLinks ? 'bg-rose-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  fields.sysGlobalBlockLinks ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <div className="text-sm font-semibold text-white">Kritik İşlemlerde Step-Up Auth</div>
              <div className="text-xs text-white/45">
                İade ve yüksek riskli admin işlemlerinde ek X-Step-Up-Token doğrulaması ister.
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-white/85 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={fields.sysRequireAdminStepUp}
                onChange={(e) => {
                  fields.setSysRequireAdminStepUp(e.target.checked);
                  setIsSystemDirty(true);
                }}
                className="accent-rose-500 w-4 h-4"
              />
              <span>{fields.sysRequireAdminStepUp ? 'Zorunlu' : 'İsteğe Bağlı'}</span>
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-white/50 mb-1.5">
              Global Yasaklı Kelimeler (virgülle ayırın)
            </label>
            <input
              type="text"
              value={fields.sysGlobalBannedWordsText}
              onChange={(e) => {
                fields.setSysGlobalBannedWordsText(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="Örn: spamkelime, yasaksite, reklam"
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title="OAuth2 & Doğrulanmış Hesap Entegrasyonları (Steam / GitHub / Google)"
        subtitle="Giriş ekranında tek tıkla oturum açma ve profil kartlarında doğrulanmış hesap rozeti sunar."
        headerRight={
          <label className="flex items-center gap-2 text-xs text-white/85 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={fields.sysSteamAuthEnabled}
              onChange={(e) => {
                fields.setSysSteamAuthEnabled(e.target.checked);
                setIsSystemDirty(true);
              }}
              className="rounded border-white/20 bg-black/40 text-sky-500"
            />
            <span>Steam OpenID Aktif</span>
          </label>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">
                OAuth Public Callback Base URL (Opsiyonel)
              </label>
              <input
                type="url"
                value={fields.sysOauthPublicBaseUrl}
                onChange={(e) => {
                  fields.setSysOauthPublicBaseUrl(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="https://ses.yahyakemalokutan.com"
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">
                Steam Web API Key {adminData?.systemConfig?.hasSteamWebApiKey ? '(Kayıtlı)' : '(Opsiyonel)'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type={showSteamKey ? 'text' : 'password'}
                  value={fields.sysSteamWebApiKey}
                  onChange={(e) => {
                    fields.setSysSteamWebApiKey(e.target.value);
                    setIsSystemDirty(true);
                  }}
                  placeholder="Steam Web API Key"
                  className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowSteamKey((v) => !v)}
                  className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/70"
                >
                  {showSteamKey ? 'Gizle' : 'Göster'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">GitHub OAuth Client ID</label>
              <input
                type="text"
                value={fields.sysGithubClientId}
                onChange={(e) => {
                  fields.setSysGithubClientId(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="Ov23li..."
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">
                GitHub Client Secret {adminData?.systemConfig?.hasGithubClientSecret ? '(Kayıtlı)' : ''}
              </label>
              <div className="flex gap-1.5">
                <input
                  type={showGithubSecret ? 'text' : 'password'}
                  value={fields.sysGithubClientSecret}
                  onChange={(e) => {
                    fields.setSysGithubClientSecret(e.target.value);
                    setIsSystemDirty(true);
                  }}
                  placeholder="GitHub Client Secret"
                  className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowGithubSecret((v) => !v)}
                  className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/70"
                >
                  {showGithubSecret ? 'Gizle' : 'Göster'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">Google OAuth Client ID</label>
              <input
                type="text"
                value={fields.sysGoogleClientId}
                onChange={(e) => {
                  fields.setSysGoogleClientId(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="....apps.googleusercontent.com"
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">
                Google Client Secret {adminData?.systemConfig?.hasGoogleClientSecret ? '(Kayıtlı)' : ''}
              </label>
              <div className="flex gap-1.5">
                <input
                  type={showGoogleSecret ? 'text' : 'password'}
                  value={fields.sysGoogleClientSecret}
                  onChange={(e) => {
                    fields.setSysGoogleClientSecret(e.target.value);
                    setIsSystemDirty(true);
                  }}
                  placeholder="Google Client Secret"
                  className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowGoogleSecret((v) => !v)}
                  className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/70"
                >
                  {showGoogleSecret ? 'Gizle' : 'Göster'}
                </button>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-black/25 border border-white/5 text-[11px] text-white/55 font-mono space-y-0.5">
            <div>Callback URL (GitHub): /api/oauth/callback/github</div>
            <div>Callback URL (Google): /api/oauth/callback/google</div>
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title={`IP Engelleme Listesi (${adminData?.bannedIps?.length || 0})`}
        subtitle="Engellenen IP adresleri yeni soket bağlantısı kuramaz."
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={ipBanInput}
              onChange={(e) => setIpBanInput(e.target.value)}
              placeholder="IP adresi (örn. 192.168.1.50)"
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
            <input
              type="text"
              value={ipBanReason}
              onChange={(e) => setIpBanReason(e.target.value)}
              placeholder="Sebep"
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
            />
            <select
              value={ipBanDuration}
              onChange={(e) => setIpBanDuration(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
            >
              <option value={0}>Kalıcı</option>
              <option value={60}>1 Saat</option>
              <option value={1440}>24 Saat</option>
              <option value={10080}>7 Gün</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!ipBanInput.trim()) return;
                onBanIp(ipBanInput.trim(), ipBanReason.trim(), ipBanDuration);
                setIpBanInput('');
              }}
              className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white border border-rose-500/30 text-xs font-bold transition"
            >
              IP Engelle
            </button>
          </div>
          {(adminData?.bannedIps || []).length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {(adminData?.bannedIps || []).map((b) => (
                <div
                  key={b.ip}
                  className="p-2.5 rounded-xl bg-black/30 border border-white/5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-rose-300">{b.ip}</span>
                    <span className="text-white/50 ml-2 truncate">{b.reason}</span>
                    {b.expiresAt && (
                      <span className="text-[10px] text-amber-300 ml-2">
                        (Bitiş: {new Date(b.expiresAt).toLocaleString('tr-TR')})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnbanIp(b.ip)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[10px] font-bold shrink-0 transition"
                  >
                    Engeli Kaldır
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title="Proaktif İzleme & Alarm Bildirimleri (Webhook / Telegram)"
        subtitle="Yüksek RAM, SQLite WAL şişmesi veya ardışık hata uyarılarını otomatik admin kanalına iletir."
        tone="amber"
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="url"
              value={fields.sysAlertWebhookUrl}
              onChange={(e) => {
                fields.setSysAlertWebhookUrl(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="Alarm Webhook URL (https://...)"
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
            <input
              type="password"
              value={fields.sysAlertTelegramBotToken}
              onChange={(e) => {
                fields.setSysAlertTelegramBotToken(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="Telegram Bot Token"
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
            <input
              type="text"
              value={fields.sysAlertTelegramChatId}
              onChange={(e) => {
                fields.setSysAlertTelegramChatId(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="Telegram Chat ID"
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
          </div>
          <div className="pt-2 border-t border-white/[0.06] flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input
              type="url"
              value={fields.sysSiemWebhookUrl}
              onChange={(e) => {
                fields.setSysSiemWebhookUrl(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="SIEM Audit Stream Webhook URL (https://...)"
              className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await authFetch(getStoredServerHost(), '/api/admin/audit/siem?format=jsonl&limit=500');
                  if (!res.ok) return;
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `cakma-siem-audit-${new Date().toISOString().slice(0, 10)}.jsonl`;
                  a.click();
                  URL.revokeObjectURL(url);
                } catch {}
              }}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white/85 font-semibold text-[11px] shrink-0 transition"
            >
              SIEM JSONL İndir
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-white/50">
              {alertTestStatus || 'Kaydettikten sonra "Test Uyarısı Gönder" ile bağlantıyı doğrulayın.'}
            </span>
            <button
              type="button"
              onClick={() => void handleTestProactiveAlert()}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 font-bold text-[11px] transition"
            >
              Test Uyarısı Gönder
            </button>
          </div>
        </div>
      </WorkspaceCard>
    </div>
  );
};
