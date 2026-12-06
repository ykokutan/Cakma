import React, { useState } from 'react';
import { Download, KeyRound, Lock, Megaphone, QrCode, ShieldAlert, Sparkles } from 'lucide-react';
import type { User } from '../../types';
import { downloadTwoFactorBackupCodes } from '../../utils/sessionAndSecurityHelpers';
import {
  type AdConsentPreference,
  getThirdPartyAdConsent,
  setThirdPartyAdConsent,
} from '../../utils/adEngine';
import { AccountSecuritySection } from './AccountSecuritySection';
import { ActiveSessionsCard } from './ActiveSessionsCard';
import { PasswordChangeCard } from './PasswordChangeCard';
import {
  WorkspaceCard,
  WorkspaceSectionHeader,
  WorkspaceSegmentedTabs,
  WorkspaceStatusBadge,
} from '../ui/WorkspaceShell';

export type SecuritySubTab = 'auth' | 'sessions';

export interface SettingsSecurityTabProps {
  subTab: SecuritySubTab;
  onChangeSubTab: (t: SecuritySubTab) => void;
  currentUser: User | null;
  isAuthenticated: boolean;
  twoFaSetup: { secret: string; otpauthUri: string } | null;
  twoFaQrDataUrl: string | null;
  twoFaCodeInput: string;
  setTwoFaCodeInput: (v: string) => void;
  twoFaDisablePassword: string;
  setTwoFaDisablePassword: (v: string) => void;
  twoFaDisableCode: string;
  setTwoFaDisableCode: (v: string) => void;
  twoFaBackupCodes: string[] | null;
  twoFaStatusMsg: { type: 'success' | 'error'; text: string } | null;
  twoFaLoading: boolean;
  onInit2fa: () => void;
  onVerifyEnable2fa: (e: React.FormEvent) => void;
  onDisable2fa: (e: React.FormEvent) => void;
  onCancel2faSetup: () => void;
  qrApproveCode: string;
  setQrApproveCode: (v: string) => void;
  qrApproveLoading: boolean;
  qrApproveMsg: { type: 'success' | 'error'; text: string } | null;
  onApproveQrDevice: (e: React.FormEvent) => void;
  onUnblockUser: (username: string) => void;
  highlightCardId?: string | null;
}

export const SettingsSecurityTab: React.FC<SettingsSecurityTabProps> = ({
  subTab,
  onChangeSubTab,
  currentUser,
  isAuthenticated,
  twoFaSetup,
  twoFaQrDataUrl,
  twoFaCodeInput,
  setTwoFaCodeInput,
  twoFaDisablePassword,
  setTwoFaDisablePassword,
  twoFaDisableCode,
  setTwoFaDisableCode,
  twoFaBackupCodes,
  twoFaStatusMsg,
  twoFaLoading,
  onInit2fa,
  onVerifyEnable2fa,
  onDisable2fa,
  onCancel2faSetup,
  qrApproveCode,
  setQrApproveCode,
  qrApproveLoading,
  qrApproveMsg,
  onApproveQrDevice,
  onUnblockUser,
  highlightCardId,
}) => {
  const [adConsent, setAdConsent] = useState<AdConsentPreference>(() => getThirdPartyAdConsent());

  const handleToggleAdConsent = (granted: boolean) => {
    const next: AdConsentPreference = granted ? 'granted' : 'denied';
    setThirdPartyAdConsent(next);
    setAdConsent(next);
  };

  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Hesap & Güvenlik"
        description="İki faktörlü doğrulama (2FA), Passkey, E2EE kasa, aktif oturumlar ve engellenen kullanıcıları yönetin."
        rightSlot={
          <WorkspaceStatusBadge
            text={currentUser?.twoFactorEnabled ? '2FA Koruma Aktif' : '2FA Kapalı'}
            tone={currentUser?.twoFactorEnabled ? 'emerald' : 'neutral'}
          />
        }
      />

      <WorkspaceSegmentedTabs
        activeTab={subTab}
        onChange={(id) => onChangeSubTab(id as SecuritySubTab)}
        tabs={[
          { id: 'auth', label: '2FA, Passkey & E2EE', icon: KeyRound },
          {
            id: 'sessions',
            label: 'Oturumlar, Şifre & Engeller',
            icon: Lock,
            badge: (currentUser?.blockedUsers || []).length > 0 ? String((currentUser?.blockedUsers || []).length) : undefined,
          },
        ]}
      />

      {subTab === 'auth' && (
        <div className="space-y-5">
          {/* 2FA Card */}
          <WorkspaceCard
            cardId="security-2fa"
            highlighted={highlightCardId === 'security-2fa'}
            title="İki Faktörlü Doğrulama (2FA / Authenticator)"
            icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
            headerRight={
              <WorkspaceStatusBadge
                text={currentUser?.twoFactorEnabled ? 'Aktif' : 'Kapalı'}
                tone={currentUser?.twoFactorEnabled ? 'emerald' : 'neutral'}
              />
            }
          >
            <div className="space-y-3">
              {twoFaStatusMsg && (
                <div
                  className={`text-xs px-3 py-2 rounded-xl border ${
                    twoFaStatusMsg.type === 'success'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-red-500/15 border-red-500/30 text-red-300'
                  }`}
                >
                  {twoFaStatusMsg.text}
                </div>
              )}

              {twoFaBackupCodes && twoFaBackupCodes.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-amber-300">
                      Tek Kullanımlık Yedek Kurtarma Kodlarınız (Güvenli Bir Yere Kaydedin):
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTwoFactorBackupCodes(
                          currentUser?.username || 'kullanici',
                          twoFaBackupCodes
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                    >
                      <Download className="w-3 h-3" />
                      <span>Kurtarma Kodlarını İndir (.txt)</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 font-mono text-xs text-white">
                    {twoFaBackupCodes.map((c) => (
                      <div key={c} className="bg-black/40 rounded-lg px-2 py-1 text-center border border-white/10">
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!isAuthenticated ? (
                <p className="text-xs text-white/50">2FA ayarlarını yönetmek için giriş yapmış olmalısınız.</p>
              ) : currentUser?.twoFactorEnabled ? (
                <form onSubmit={onDisable2fa} className="space-y-2.5 pt-1">
                  <p className="text-xs text-white/60">
                    2FA şu anda hesabınızı koruyor. Devre dışı bırakmak için şifrenizi ve güncel 6 haneli kodunuzu girin:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      required
                      value={twoFaDisablePassword}
                      onChange={(e) => setTwoFaDisablePassword(e.target.value)}
                      placeholder="Mevcut Şifre"
                      className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:ring-2 focus:ring-red-500"
                    />
                    <input
                      type="text"
                      required
                      value={twoFaDisableCode}
                      onChange={(e) => setTwoFaDisableCode(e.target.value)}
                      placeholder="6 haneli 2FA kodu"
                      className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={twoFaLoading}
                    className="px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/30 text-xs font-semibold transition disabled:opacity-50"
                  >
                    {twoFaLoading ? 'İşleniyor...' : '2FA Korumasını Kapat'}
                  </button>
                </form>
              ) : twoFaSetup ? (
                <form onSubmit={onVerifyEnable2fa} className="space-y-3 pt-1">
                  <div className="flex flex-col sm:flex-row items-center gap-4 bg-black/30 p-3 rounded-xl border border-white/10">
                    {twoFaQrDataUrl && (
                      <img
                        src={twoFaQrDataUrl}
                        alt="2FA QR Code"
                        className="w-36 h-36 rounded-lg bg-white p-1.5 shrink-0"
                      />
                    )}
                    <div className="space-y-2 text-xs text-white/70 min-w-0">
                      <div>
                        Google Authenticator, Authy veya Microsoft Authenticator ile QR kodu okutun.
                      </div>
                      <div>
                        <div className="text-[10px] text-white/40 uppercase font-semibold">Manuel Kurulum Anahtarı:</div>
                        <div className="font-mono text-white bg-black/40 px-2.5 py-1.5 rounded-lg border border-white/10 break-all select-all mt-1">
                          {twoFaSetup.secret}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      value={twoFaCodeInput}
                      onChange={(e) => setTwoFaCodeInput(e.target.value)}
                      placeholder="Uygulamadaki 6 haneli kodu girin"
                      className="flex-1 bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={twoFaLoading}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition disabled:opacity-50"
                    >
                      {twoFaLoading ? 'Doğrulanıyor...' : 'Doğrula ve Etkinleştir'}
                    </button>
                    <button
                      type="button"
                      onClick={onCancel2faSetup}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white/70"
                    >
                      İptal
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-white/55">
                    Giriş yaparken şifrenize ek olarak telefonunuzdaki 6 haneli doğrulama kodunu isteyin.
                  </p>
                  <button
                    type="button"
                    onClick={onInit2fa}
                    disabled={twoFaLoading}
                    className="shrink-0 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold shadow transition disabled:opacity-50"
                  >
                    {twoFaLoading ? 'Hazırlanıyor...' : "2FA'yı Etkinleştir"}
                  </button>
                </div>
              )}
            </div>
          </WorkspaceCard>

          {/* Passkey, E2EE Vault, KVKK, Email & Account Deletion */}
          <div
            data-setting-card-id="security-passkey"
            className={
              highlightCardId === 'security-passkey'
                ? 'rounded-2xl ring-2 ring-amber-400/80 transition-all'
                : ''
            }
          >
            <AccountSecuritySection />
          </div>

          {isAuthenticated && (
            <WorkspaceCard
              cardId="security-qr"
              highlighted={highlightCardId === 'security-qr'}
              title="Cihaz Onayla (QR / Eşleştirme Kodu)"
              subtitle="Başka bir bilgisayarda veya telefonda açılan QR giriş kodunu buraya girerek şifresiz oturum açabilirsiniz."
              icon={<QrCode className="w-4 h-4 text-sky-400" />}
            >
              <div className="space-y-3">
                {qrApproveMsg && (
                  <div
                    className={`text-xs px-3 py-2 rounded-xl border ${
                      qrApproveMsg.type === 'success'
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    {qrApproveMsg.text}
                  </div>
                )}
                <form onSubmit={onApproveQrDevice} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={qrApproveCode}
                    onChange={(e) => setQrApproveCode(e.target.value)}
                    placeholder="8 haneli kod veya cakma://qr-login..."
                    className="flex-1 bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder:text-white/30 outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={qrApproveLoading || !qrApproveCode.trim()}
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold transition disabled:opacity-50 shrink-0"
                  >
                    {qrApproveLoading ? 'Onaylanıyor...' : 'Onayla'}
                  </button>
                </form>
              </div>
            </WorkspaceCard>
          )}
        </div>
      )}

      {subTab === 'sessions' && (
        <div className="space-y-5">
          <div
            data-setting-card-id="security-sessions"
            className={
              highlightCardId === 'security-sessions'
                ? 'rounded-2xl ring-2 ring-amber-400/80 transition-all'
                : ''
            }
          >
            <ActiveSessionsCard />
          </div>

          <PasswordChangeCard />

          {/* KVKK 3rd-Party Ad Consent Card */}
          <WorkspaceCard
            cardId="privacy-ads-consent"
            highlighted={highlightCardId === 'privacy-ads-consent'}
            title="Üçüncü Parti Reklam & SDK Onayı (KVKK)"
            icon={<Megaphone className="w-4 h-4 text-amber-400" />}
            headerRight={
              <WorkspaceStatusBadge
                text={adConsent === 'granted' ? 'Onaylı (AdSense/AdMob)' : 'Kapalı (Yerli Bağlamsal)'}
                tone={adConsent === 'granted' ? 'amber' : 'emerald'}
              />
            }
          >
            <div className="space-y-3 text-xs text-white/70 leading-relaxed">
              <p>
                Çakma'daki <strong className="text-white">Sponsorlu / Reklam</strong> kartları davranışsal takip yapmadan bağlamsal olarak sunulur (Adminler ve aktif VIP/Dedicated lisans sahipleri tamamen reklamsızdır). Web üzerinde Google AdSense veya Android APK üzerinde AdMob yalnızca aşağıdaki açık rızanız etkinse yüklenir; masaüstü (Tauri) sürümünde 3. parti reklam SDK'ları hiçbir zaman çalıştırılmaz.
              </p>
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                <div>
                  <div className="font-bold text-white">Üçüncü Parti Reklam Ağlarına Açık Rıza Ver</div>
                  <div className="text-[11px] text-white/50 mt-0.5">
                    Kapalıyken (varsayılan) yalnızca çerezsiz yerli sponsor kartları gösterilir.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={adConsent === 'granted'}
                  onChange={(e) => handleToggleAdConsent(e.target.checked)}
                  className="accent-amber-500 w-4 h-4 shrink-0"
                  aria-label="Üçüncü Parti Reklam Ağlarına Açık Rıza Ver"
                />
              </label>
            </div>
          </WorkspaceCard>

          <WorkspaceCard
            cardId="security-blocked"
            highlighted={highlightCardId === 'security-blocked'}
            title="Engellenen Kullanıcılar"
            icon={<ShieldAlert className="w-4 h-4 text-red-400" />}
            headerRight={
              <span className="text-[11px] text-white/50 tabular-nums">
                {(currentUser?.blockedUsers || []).length} kişi
              </span>
            }
          >
            {!currentUser?.blockedUsers || currentUser.blockedUsers.length === 0 ? (
              <p className="text-xs text-white/45">Şu anda engellediğiniz bir kullanıcı yok.</p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {currentUser.blockedUsers.map((blockedName) => (
                  <div
                    key={blockedName}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/5"
                  >
                    <span className="text-xs font-medium text-white/85">{blockedName}</span>
                    <button
                      type="button"
                      onClick={() => onUnblockUser(blockedName)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white/80 hover:text-white transition"
                    >
                      Engeli Kaldır
                    </button>
                  </div>
                ))}
              </div>
            )}
          </WorkspaceCard>
        </div>
      )}
    </div>
  );
};
