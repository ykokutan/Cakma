import React, { useState } from 'react';
import { Activity, Wifi } from 'lucide-react';
import { authFetch } from '../../../utils/authFetch';
import type { AdminDashboardData } from '../adminTypes';
import type { AdminSystemFormController } from '../useAdminSystemForm';
import { WorkspaceCard, WorkspaceStatusBadge } from '../../ui/WorkspaceShell';

interface LiveKitTestResult {
  ok: boolean;
  livekit?: {
    url: string;
    configured: boolean;
    reachable: boolean;
    status: number;
    latencyMs: number;
    message: string;
  };
  turn?: {
    configured: boolean;
    valid: boolean;
    message: string;
  };
  error?: string;
}

interface SystemMediaSectionProps {
  adminData: AdminDashboardData | null;
  currentServerHost: string;
  form: AdminSystemFormController;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const SystemMediaSection: React.FC<SystemMediaSectionProps> = ({
  adminData,
  currentServerHost,
  form,
  onNotify,
}) => {
  const { fields, isSystemDirty, setIsSystemDirty } = form;
  const [livekitTestBusy, setLivekitTestBusy] = useState(false);
  const [livekitTestResult, setLivekitTestResult] = useState<LiveKitTestResult | null>(null);
  const [showMediaS3Secret, setShowMediaS3Secret] = useState(false);
  const [mediaS3TestBusy, setMediaS3TestBusy] = useState(false);
  const [mediaS3TestResult, setMediaS3TestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleLiveKitTest = async () => {
    setLivekitTestBusy(true);
    setLivekitTestResult(null);
    try {
      const res = await authFetch(currentServerHost, '/api/admin/livekit-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          livekitUrl: fields.sysLivekitUrl,
          livekitApiKey: fields.sysLivekitApiKey,
          livekitApiSecret: fields.sysLivekitApiSecret,
          turnUrl: fields.sysTurnUrl,
          turnUsername: fields.sysTurnUsername,
          turnCredential: fields.sysTurnCredential,
        }),
      });
      const data = await res.json();
      setLivekitTestResult(data);
    } catch {
      setLivekitTestResult({ ok: false, error: 'LiveKit test isteği sunucuya ulaşamadı.' });
    } finally {
      setLivekitTestBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <WorkspaceCard
        title="LiveKit SFU (Hibrit Medya Sunucusu) & TURN"
        subtitle="Kalabalık odaları P2P Mesh yerine otomatik olarak LiveKit SFU'ya geçirir."
        headerRight={
          <div className="flex items-center gap-2">
            {adminData?.livekitStatus && (
              <WorkspaceStatusBadge
                text={
                  adminData.livekitStatus.reachable
                    ? 'Aktif & Erişilebilir'
                    : adminData.livekitStatus.reason
                }
                tone={adminData.livekitStatus.reachable ? 'emerald' : 'amber'}
              />
            )}
            <button
              type="button"
              disabled={livekitTestBusy}
              onClick={handleLiveKitTest}
              className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-50 border border-cyan-500/30 text-cyan-200 text-[11px] font-bold flex items-center gap-1.5 transition"
            >
              <Wifi className="w-3.5 h-3.5" />
              {livekitTestBusy ? 'Test Ediliyor...' : 'LiveKit & TURN Test Et'}
            </button>
            <button
              type="button"
              onClick={() => {
                fields.setSysSfuEnabled((v) => !v);
                setIsSystemDirty(true);
              }}
              className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                fields.sysSfuEnabled ? 'bg-emerald-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                  fields.sysSfuEnabled ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          {fields.sysSfuEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">
                  Hibrit Geçiş Eşiği (Kişi Sayısı)
                </label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={fields.sysSfuThreshold}
                  onChange={(e) => {
                    fields.setSysSfuThreshold(Math.min(30, Math.max(2, Number(e.target.value) || 6)));
                    setIsSystemDirty(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">
                  LiveKit URL (İsteğe bağlı)
                </label>
                <input
                  type="text"
                  value={fields.sysLivekitUrl}
                  onChange={(e) => {
                    fields.setSysLivekitUrl(e.target.value);
                    setIsSystemDirty(true);
                  }}
                  placeholder="http://127.0.0.1:7880"
                  className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">
                  LiveKit API Key (İsteğe bağlı)
                </label>
                <input
                  type="text"
                  value={fields.sysLivekitApiKey}
                  onChange={(e) => {
                    fields.setSysLivekitApiKey(e.target.value);
                    setIsSystemDirty(true);
                  }}
                  placeholder="Otomatik (.livekit-secrets)"
                  className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-white/50 uppercase mb-1">
                  LiveKit API Secret (İsteğe bağlı)
                </label>
                <input
                  type="password"
                  value={fields.sysLivekitApiSecret}
                  onChange={(e) => {
                    fields.setSysLivekitApiSecret(e.target.value);
                    setIsSystemDirty(true);
                  }}
                  placeholder="Otomatik (.livekit-secrets)"
                  className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-emerald-400"
                />
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-white/10">
                <div className="text-[11px] font-semibold text-cyan-300 uppercase tracking-wider mb-2">
                  Özel TURN Sunucusu (CGNAT / Dış Ağ Geçişi — İsteğe Bağlı)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={fields.sysTurnUrl}
                    onChange={(e) => {
                      fields.setSysTurnUrl(e.target.value);
                      setIsSystemDirty(true);
                    }}
                    placeholder="turn:turn.alanadiniz.com:3478"
                    className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                  <input
                    type="text"
                    value={fields.sysTurnUsername}
                    onChange={(e) => {
                      fields.setSysTurnUsername(e.target.value);
                      setIsSystemDirty(true);
                    }}
                    placeholder="TURN Kullanıcı Adı"
                    className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                  <input
                    type="password"
                    value={fields.sysTurnCredential}
                    onChange={(e) => {
                      fields.setSysTurnCredential(e.target.value);
                      setIsSystemDirty(true);
                    }}
                    placeholder="TURN Şifre (Statik)"
                    className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
                  <input
                    type="password"
                    value={fields.sysTurnSecret}
                    onChange={(e) => {
                      fields.setSysTurnSecret(e.target.value);
                      setIsSystemDirty(true);
                    }}
                    placeholder="Coturn HMAC Shared Secret (use-auth-secret)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                  <input
                    type="number"
                    min={60}
                    max={86400}
                    value={fields.sysTurnTtlSeconds}
                    onChange={(e) => {
                      fields.setSysTurnTtlSeconds(Math.min(86400, Math.max(60, Number(e.target.value) || 3600)));
                      setIsSystemDirty(true);
                    }}
                    placeholder="TTL (sn: 3600)"
                    title="Süreli TURN kimlik geçerlilik süresi (saniye)"
                    className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            </div>
          )}

          {livekitTestResult && (
            <div
              className={`p-3 rounded-xl text-xs border space-y-1 ${
                livekitTestResult.ok
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
              }`}
            >
              {livekitTestResult.error && <div>❌ {livekitTestResult.error}</div>}
              {livekitTestResult.livekit && (
                <div className="flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    <b>LiveKit ({livekitTestResult.livekit.url}):</b> {livekitTestResult.livekit.message}
                  </span>
                </div>
              )}
              {livekitTestResult.turn && (
                <div className="text-[11px] opacity-90 pl-5">
                  <b>TURN:</b> {livekitTestResult.turn.message}
                </div>
              )}
            </div>
          )}
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title="S3 / Cloudflare R2 Doğrudan Medya Depolama (CDN Offload)"
        subtitle="Sohbet dosyalarını, ekran kliplerini ve videoları özel S3/R2 bucket'ına yükler."
        headerRight={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={mediaS3TestBusy}
              onClick={async () => {
                if (isSystemDirty) {
                  onNotify('error', 'Lütfen önce sistem ayarlarını kaydedin, sonra test edin.');
                  return;
                }
                setMediaS3TestBusy(true);
                setMediaS3TestResult(null);
                try {
                  const resp = await authFetch(currentServerHost, '/api/admin/test-media-s3', { method: 'POST' });
                  const data = await resp.json().catch(() => null);
                  if (resp.ok && data?.ok) {
                    setMediaS3TestResult({
                      ok: true,
                      message: `Test yükleme başarılı: ${data.bucket}/${data.key}`,
                    });
                  } else {
                    setMediaS3TestResult({
                      ok: false,
                      message: data?.error || 'S3/R2 medya testi başarısız oldu.',
                    });
                  }
                } catch {
                  setMediaS3TestResult({ ok: false, message: 'Sunucuya bağlanılamadı.' });
                } finally {
                  setMediaS3TestBusy(false);
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/30 text-cyan-200 text-[11px] font-bold transition disabled:opacity-40"
            >
              {mediaS3TestBusy ? 'Test Ediliyor...' : 'Medya S3 Test Et'}
            </button>
            <button
              type="button"
              onClick={() => {
                fields.setSysMediaS3Enabled(!fields.sysMediaS3Enabled);
                setIsSystemDirty(true);
              }}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                fields.sysMediaS3Enabled ? 'bg-emerald-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  fields.sysMediaS3Enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-black/25 border border-white/10 cursor-pointer select-none text-xs text-white/85">
            <input
              type="checkbox"
              checked={fields.sysMediaS3UseBackupCredentials}
              onChange={(e) => {
                fields.setSysMediaS3UseBackupCredentials(e.target.checked);
                setIsSystemDirty(true);
              }}
              className="rounded border-white/20 bg-black/40 text-cyan-500"
            />
            <span>Yedekleme S3 kimlik bilgilerini kullan</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {!fields.sysMediaS3UseBackupCredentials && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-white/50 mb-1">Medya S3 / R2 Endpoint URL</label>
                  <input
                    type="url"
                    value={fields.sysMediaS3Endpoint}
                    onChange={(e) => {
                      fields.setSysMediaS3Endpoint(e.target.value);
                      setIsSystemDirty(true);
                    }}
                    placeholder="https://<account-id>.r2.cloudflarestorage.com"
                    className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/50 mb-1">Medya S3 Region</label>
                  <input
                    type="text"
                    value={fields.sysMediaS3Region}
                    onChange={(e) => {
                      fields.setSysMediaS3Region(e.target.value);
                      setIsSystemDirty(true);
                    }}
                    placeholder="auto"
                    className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/50 mb-1">Medya Access Key ID</label>
                  <input
                    type="text"
                    value={fields.sysMediaS3AccessKey}
                    onChange={(e) => {
                      fields.setSysMediaS3AccessKey(e.target.value);
                      setIsSystemDirty(true);
                    }}
                    placeholder="AKIA..."
                    className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/50 mb-1">
                    Medya Secret Access Key {adminData?.systemConfig?.hasMediaS3SecretKey ? '(Kayıtlı)' : ''}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type={showMediaS3Secret ? 'text' : 'password'}
                      value={fields.sysMediaS3SecretKey}
                      onChange={(e) => {
                        fields.setSysMediaS3SecretKey(e.target.value);
                        setIsSystemDirty(true);
                      }}
                      placeholder="Secret key"
                      className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMediaS3Secret((v) => !v)}
                      className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/70"
                    >
                      {showMediaS3Secret ? 'Gizle' : 'Göster'}
                    </button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1">Medya Bucket Adı</label>
              <input
                type="text"
                value={fields.sysMediaS3Bucket}
                onChange={(e) => {
                  fields.setSysMediaS3Bucket(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="cakma-media"
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-white/50 mb-1">Prefix</label>
                <input
                  type="text"
                  value={fields.sysMediaS3Prefix}
                  onChange={(e) => {
                    fields.setSysMediaS3Prefix(e.target.value);
                    setIsSystemDirty(true);
                  }}
                  placeholder="uploads/"
                  className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-white/50 mb-1">Min. Boyut (KB)</label>
                <input
                  type="number"
                  min={0}
                  max={25000}
                  value={fields.sysMediaS3MinSizeKb}
                  onChange={(e) => {
                    fields.setSysMediaS3MinSizeKb(Number(e.target.value) || 0);
                    setIsSystemDirty(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-white/50 mb-1">
                Opsiyonel Public CDN URL
              </label>
              <input
                type="url"
                value={fields.sysMediaS3PublicBaseUrl}
                onChange={(e) => {
                  fields.setSysMediaS3PublicBaseUrl(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="https://cdn.alanadiniz.com"
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {mediaS3TestResult && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                mediaS3TestResult.ok
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
              }`}
            >
              {mediaS3TestResult.ok ? '✅ ' : '❌ '}
              {mediaS3TestResult.message}
            </div>
          )}
        </div>
      </WorkspaceCard>
    </div>
  );
};
