import React from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MailCheck,
  QrCode,
  RefreshCw,
  User,
  UserPlus,
} from 'lucide-react';
import { type AppLanguage, t } from '../../utils/i18n';
import { evaluatePasswordStrength, normalizeOtpInput, validateUsername } from '../../utils/authValidation';
import { isWebAuthnSupported } from '../../utils/webauthn';
import type { OAuthProvidersAvailability } from '../../utils/oauthClient';
import type { VerifiedProviderId } from '../../types';
import type { LegalDocumentId } from '../../data/legalDocuments';
import { OtpCodeInput } from './OtpCodeInput';

const AVATAR_OPTIONS = ['🛡️', '🚀', '🎮', '⚡', '🎧', '👾', '🐱', '🐺', '🔥', '💻', '👑', '🦊'];
const STRENGTH_COLORS = ['bg-white/10', 'bg-rose-500', 'bg-amber-400', 'bg-emerald-400', 'bg-teal-400'];

export interface AuthCredentialsFormBodyProps {
  language: AppLanguage;
  isRegister: boolean;
  isConnected: boolean;
  loading: boolean;
  passkeyLoading: boolean;
  oauthLoading: VerifiedProviderId | null;
  oauthProviders: OAuthProvidersAvailability;
  oauthNeedsInvite: boolean;
  avatar: string;
  setAvatar: (v: string) => void;
  username: string;
  setUsername: (v: string) => void;
  email: string;
  onEmailChange: (v: string) => void;
  emailValid: boolean;
  requireEmailVerif: boolean;
  emailCode: string;
  setEmailCode: (v: string) => void;
  emailCodeSending: boolean;
  emailCodeCooldown: number;
  emailCodeFeedback: { ok: boolean; text: string } | null;
  onSendEmailCode: () => void;
  password: string;
  setPassword: (v: string) => void;
  confirmPassword: string;
  setConfirmPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  showConfirmPassword: boolean;
  setShowConfirmPassword: React.Dispatch<React.SetStateAction<boolean>>;
  capsLockOn: boolean;
  onKeyModifiers: (e: React.KeyboardEvent | React.MouseEvent) => void;
  strongPolicyMode: boolean;
  rememberUsername: boolean;
  setRememberUsername: (v: boolean) => void;
  inviteOnlyMode: boolean;
  inviteCode: string;
  setInviteCode: (v: string) => void;
  honeypot: string;
  setHoneypot: (v: string) => void;
  challengeQuestion: string;
  challengeAnswer: string;
  setChallengeAnswer: (v: string) => void;
  onReloadChallenge: () => void;
  acceptedTerms: boolean;
  setAcceptedTerms: (v: boolean) => void;
  onOpenLegalDoc: (doc: LegalDocumentId) => void;
  onOpenForgotMode: () => void;
  onPasskeyLogin: () => void;
  onOpenQrLogin: () => void;
  onOAuthLogin: (provider: VerifiedProviderId) => void;
  onSwitchAuthMode: (registerMode: boolean) => void;
}

export const AuthCredentialsFormBody: React.FC<AuthCredentialsFormBodyProps> = (p) => {
  const usernameCheck = validateUsername(p.username);
  const passwordStrength = evaluatePasswordStrength(p.password);
  const passwordsMismatch = p.isRegister && p.confirmPassword.length > 0 && p.password !== p.confirmPassword;

  return (
    <>
      {p.isRegister && (
        <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500/25 to-amber-500/15 border border-white/15 flex items-center justify-center text-xl shadow-inner shrink-0">
                {p.avatar}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{p.username.trim() || 'kullanici_adi'}</div>
                <div className="text-[10px] text-white/45 truncate">Canlı Profil Önizlemesi</div>
              </div>
            </div>
            <span className="text-[10px] font-semibold text-white/45 uppercase shrink-0">Avatar Seç</span>
          </div>
          <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
            {AVATAR_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => p.setAvatar(opt)}
                className={`h-8 rounded-xl bg-white/5 hover:scale-105 transition flex items-center justify-center text-base border ${
                  p.avatar === opt ? 'border-rose-400 bg-rose-400/15 ring-1 ring-rose-400/40' : 'border-white/10 hover:border-white/25'
                }`}
                aria-label={`Avatar ${opt}`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-[11px] font-semibold text-white/50 uppercase">
            {p.isRegister ? t(p.language, 'usernameLabel') : t(p.language, 'usernameOrEmailLabel')}
          </label>
          {p.isRegister && p.username.trim().length > 0 && (
            <span className={`text-[10px] font-semibold ${usernameCheck.valid ? 'text-emerald-300' : 'text-rose-300'}`}>
              {usernameCheck.valid ? 'Uygun' : usernameCheck.reason}
            </span>
          )}
        </div>
        <div className="relative">
          <User className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            required
            autoComplete="username"
            value={p.username}
            onChange={(e) => p.setUsername(e.target.value)}
            placeholder={p.isRegister ? 'Örn: ahmet_01' : 'Kullanıcı adınız veya E-Posta'}
            className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl pl-9 pr-3.5 py-2.5 outline-none focus:ring-2 focus:ring-rose-500 placeholder:text-white/25"
          />
        </div>
      </div>

      {p.isRegister && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-[11px] font-semibold text-white/50 uppercase">{t(p.language, 'emailLabel')}</label>
            {p.email.trim().length > 0 && (
              <span className={`text-[10px] font-semibold inline-flex items-center gap-1 ${p.emailValid ? 'text-emerald-300' : 'text-rose-300'}`}>
                {p.emailValid ? (<><CheckCircle2 className="w-3 h-3" /> Geçerli</>) : 'Geçersiz format'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Mail className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                autoComplete="email"
                value={p.email}
                onChange={(e) => p.onEmailChange(e.target.value)}
                placeholder="ahmet@example.com"
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl pl-9 pr-3.5 py-2.5 outline-none focus:ring-2 focus:ring-rose-500 placeholder:text-white/25"
              />
            </div>
            {p.requireEmailVerif && (
              <button
                type="button"
                onClick={p.onSendEmailCode}
                disabled={p.emailCodeSending || p.emailCodeCooldown > 0 || !p.emailValid || !p.isConnected}
                className="px-3 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold transition disabled:opacity-50 shrink-0 inline-flex items-center gap-1.5"
              >
                {p.emailCodeSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MailCheck className="w-3.5 h-3.5" />}
                {p.emailCodeSending ? t(p.language, 'sending') : p.emailCodeCooldown > 0 ? `${p.emailCodeCooldown} sn` : t(p.language, 'sendCode')}
              </button>
            )}
          </div>

          {p.requireEmailVerif && p.emailCodeFeedback && (
            <div className={`px-3 py-2 rounded-xl text-[11px] border ${p.emailCodeFeedback.ok ? 'bg-emerald-400/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-400/10 border-rose-500/30 text-rose-300'}`}>
              {p.emailCodeFeedback.text}
            </div>
          )}

          {p.requireEmailVerif && (
            <div className="p-3 rounded-2xl bg-white/[0.03] border border-emerald-500/25 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-emerald-300">
                <span>6 Haneli E-Posta Doğrulama Kodu</span>
                <span className="font-mono text-white/50">{normalizeOtpInput(p.emailCode, 6).length}/6</span>
              </div>
              <OtpCodeInput value={p.emailCode} onChange={p.setEmailCode} length={6} accent="emerald" disabled={p.loading} ariaLabel="E-posta doğrulama kodu" />
              {!p.emailCodeFeedback && (
                <div className="text-[11px] text-white/50">Önce <b>Kod Gönder</b> butonuna basın. Mail görünmezse Spam / Gereksiz klasörünü kontrol edin.</div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <div className={p.isRegister ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : ''}>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-semibold text-white/50 uppercase">{t(p.language, 'passwordLabel')}</label>
              {p.capsLockOn && <span className="text-[10px] font-bold text-amber-300">Caps Lock Açık</span>}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={p.showPassword ? 'text' : 'password'}
                required
                autoComplete={p.isRegister ? 'new-password' : 'current-password'}
                value={p.password}
                onChange={(e) => p.setPassword(e.target.value)}
                onKeyUp={p.onKeyModifiers}
                onKeyDown={p.onKeyModifiers}
                placeholder="••••••••"
                className="w-full bg-white/5 border border-white/10 text-white text-xs rounded-xl pl-9 pr-9 py-2.5 outline-none focus:ring-2 focus:ring-rose-500 placeholder:text-white/25"
              />
              <button type="button" onClick={() => p.setShowPassword((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/45 hover:text-white transition" aria-label={p.showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}>
                {p.showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {p.isRegister && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-white/50 uppercase">{t(p.language, 'confirmPasswordLabel')}</label>
                {p.confirmPassword.length > 0 && (
                  <span className={`text-[10px] font-semibold ${passwordsMismatch ? 'text-rose-300' : 'text-emerald-300'}`}>
                    {passwordsMismatch ? 'Eşleşmiyor' : 'Eşleşti'}
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={p.showConfirmPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={p.confirmPassword}
                  onChange={(e) => p.setConfirmPassword(e.target.value)}
                  onKeyUp={p.onKeyModifiers}
                  onKeyDown={p.onKeyModifiers}
                  placeholder="••••••••"
                  className={`w-full bg-white/5 border text-white text-xs rounded-xl pl-9 pr-9 py-2.5 outline-none focus:ring-2 placeholder:text-white/25 ${passwordsMismatch ? 'border-rose-500/60 focus:ring-rose-500' : 'border-white/10 focus:ring-rose-500'}`}
                />
                <button type="button" onClick={() => p.setShowConfirmPassword((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/45 hover:text-white transition" aria-label={p.showConfirmPassword ? 'Şifre tekrarını gizle' : 'Şifre tekrarını göster'}>
                  {p.showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}
        </div>

        {p.isRegister && p.password.length > 0 && (
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center gap-2">
              <div className="flex-1 grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((seg) => (
                  <div key={seg} className={`h-1.5 rounded-full transition-all duration-300 ${passwordStrength.level >= seg ? STRENGTH_COLORS[passwordStrength.level] : 'bg-white/10'}`} />
                ))}
              </div>
              <span className="text-[10px] font-bold text-white/75 shrink-0">{passwordStrength.label}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { ok: passwordStrength.checks.hasLen, text: '8+ karakter' },
                { ok: passwordStrength.checks.hasUpper, text: 'A-Z' },
                { ok: passwordStrength.checks.hasLower, text: 'a-z' },
                { ok: passwordStrength.checks.hasDigit, text: '0-9' },
                { ok: passwordStrength.checks.hasSymbol, text: 'Sembol' },
              ].map((chip) => (
                <span
                  key={chip.text}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                    chip.ok
                      ? 'bg-emerald-400/10 border-emerald-500/35 text-emerald-300'
                      : p.strongPolicyMode && chip.text !== 'Sembol'
                      ? 'bg-amber-400/10 border-amber-500/30 text-amber-200'
                      : 'bg-white/5 border-white/10 text-white/45'
                  }`}
                >
                  {chip.ok && <Check className="w-2.5 h-2.5" />}
                  {chip.text}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {!p.isRegister && (
        <div className="flex items-center justify-between pt-0.5 gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white cursor-pointer select-none">
            <input type="checkbox" checked={p.rememberUsername} onChange={(e) => p.setRememberUsername(e.target.checked)} className="rounded border-white/20 bg-white/10 text-rose-500 focus:ring-rose-500" />
            {t(p.language, 'rememberUsername')}
          </label>
          <button type="button" onClick={p.onOpenForgotMode} className="text-xs font-semibold text-rose-400 hover:text-rose-300 transition">
            {t(p.language, 'forgotPasswordLink')}
          </button>
        </div>
      )}

      {p.isRegister && p.inviteOnlyMode && (
        <div>
          <label className="block text-[11px] font-semibold text-amber-300 uppercase mb-1">Kayıt Davet Kodu (Zorunlu)</label>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-amber-300/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              required
              value={p.inviteCode}
              onChange={(e) => p.setInviteCode(e.target.value.toUpperCase())}
              placeholder="Örn: A1B2C3D4"
              className="w-full bg-white/5 border border-amber-500/35 text-white font-mono text-xs rounded-xl pl-9 pr-3.5 py-2.5 outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-white/25"
            />
          </div>
        </div>
      )}

      {p.isRegister && (
        <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
          <input type="text" name="website" value={p.honeypot} onChange={(e) => p.setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-semibold text-white/55 uppercase">
              Güvenlik Doğrulaması: <span className="text-cyan-300 font-mono text-xs">{p.challengeQuestion || 'Bağlantı bekleniyor...'}</span>
            </label>
            <button type="button" onClick={p.onReloadChallenge} disabled={!p.isConnected} className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-semibold text-white/70 hover:text-white inline-flex items-center gap-1 disabled:opacity-50 transition">
              <RefreshCw className="w-3 h-3" /> Yenile
            </button>
          </div>
          <input type="number" required value={p.challengeAnswer} onChange={(e) => p.setChallengeAnswer(e.target.value)} placeholder="İşlemin sonucunu yazın..." className="w-full bg-white/5 border border-white/10 text-white font-mono text-xs rounded-xl px-3.5 py-2 outline-none focus:ring-2 focus:ring-rose-500 placeholder:text-white/25" />
        </div>
      )}

      {p.isRegister && (
        <div className={`p-2.5 rounded-xl border transition space-y-1.5 ${p.acceptedTerms ? 'bg-emerald-500/[0.06] border-emerald-500/30' : 'bg-amber-500/[0.06] border-amber-500/35'}`}>
          <label className="flex items-start gap-2.5 text-[11px] text-white/80 leading-relaxed cursor-pointer select-none">
            <input type="checkbox" required checked={p.acceptedTerms} onChange={(e) => p.setAcceptedTerms(e.target.checked)} className="mt-0.5 rounded border-white/25 bg-white/10 text-emerald-500 focus:ring-emerald-500 shrink-0" />
            <span>
              <button type="button" onClick={(e) => { e.preventDefault(); p.onOpenLegalDoc('terms'); }} className="font-semibold text-rose-300 hover:text-rose-200 underline">Kullanıcı Sözleşmesi</button>,{' '}
              <button type="button" onClick={(e) => { e.preventDefault(); p.onOpenLegalDoc('privacy'); }} className="font-semibold text-rose-300 hover:text-rose-200 underline">Gizlilik Politikası</button>,{' '}
              <button type="button" onClick={(e) => { e.preventDefault(); p.onOpenLegalDoc('kvkk'); }} className="font-semibold text-rose-300 hover:text-rose-200 underline">KVKK Aydınlatma Metni</button> ve{' '}
              <button type="button" onClick={(e) => { e.preventDefault(); p.onOpenLegalDoc('community'); }} className="font-semibold text-rose-300 hover:text-rose-200 underline">Topluluk Kuralları</button>&apos;nı okudum ve kabul ediyorum.
            </span>
          </label>
          {!p.acceptedTerms && <div className="text-[10px] text-amber-200/85 pl-6">Kayıt olabilmek için sözleşmeleri onaylamanız zorunludur.</div>}
        </div>
      )}

      <button
        type="submit"
        disabled={p.loading || !p.isConnected || (p.isRegister && !p.acceptedTerms)}
        className="w-full py-2.5 bg-gradient-to-r from-rose-500 via-red-500 to-rose-600 hover:brightness-110 text-white font-bold text-xs rounded-xl transition shadow-lg shadow-rose-500/25 flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
      >
        {p.loading || !p.isConnected ? <Loader2 className="w-4 h-4 animate-spin" /> : p.isRegister ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
        {!p.isConnected ? t(p.language, 'connectingServer') : p.loading ? 'İşleniyor...' : p.isRegister ? t(p.language, 'registerSubmit') : t(p.language, 'loginSubmit')}
      </button>

      {!p.isRegister && isWebAuthnSupported() && (
        <button
          type="button"
          data-testid="passkey-login-btn"
          onClick={p.onPasskeyLogin}
          disabled={p.passkeyLoading || p.loading || !p.isConnected}
          className="w-full py-2.5 bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <KeyRound className="w-3.5 h-3.5 text-sky-400" />
          <span>{p.passkeyLoading ? 'Passkey doğrulanıyor...' : t(p.language, 'loginWithPasskey')}</span>
        </button>
      )}

      {!p.isRegister && (
        <button
          type="button"
          data-testid="qr-login-btn"
          onClick={p.onOpenQrLogin}
          disabled={p.loading || !p.isConnected}
          className="w-full py-2.5 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/30 text-sky-200 font-semibold text-xs rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <QrCode className="w-3.5 h-3.5 text-sky-400" />
          <span>QR Kod / Eşleştirme Kodu ile Giriş</span>
        </button>
      )}

      {(p.oauthProviders.steam || p.oauthProviders.github || p.oauthProviders.google) && (
        <div className="pt-2 space-y-2">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-white/40 font-semibold">
            <span className="flex-1 h-px bg-white/10" />
            <span>veya Bağlı Hesap ile Devam Et</span>
            <span className="flex-1 h-px bg-white/10" />
          </div>

          {(p.oauthNeedsInvite || (p.oauthProviders.inviteOnly && !p.isRegister)) && (
            <input type="text" value={p.inviteCode} onChange={(e) => p.setInviteCode(e.target.value.toUpperCase())} placeholder="Davet kodu (yeni OAuth hesabı için gerekli)" className="w-full px-3 py-2 rounded-xl bg-black/40 border border-amber-500/35 text-xs text-white font-mono placeholder:text-white/35 outline-none focus:border-amber-400" />
          )}

          <div className="grid grid-cols-3 gap-2">
            {p.oauthProviders.steam && (
              <button type="button" onClick={() => p.onOAuthLogin('steam')} disabled={Boolean(p.oauthLoading) || p.loading || !p.isConnected} className="py-2 px-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-40">
                {p.oauthLoading === 'steam' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>🎮</span>}
                <span>Steam</span>
              </button>
            )}
            {p.oauthProviders.github && (
              <button type="button" onClick={() => p.onOAuthLogin('github')} disabled={Boolean(p.oauthLoading) || p.loading || !p.isConnected} className="py-2 px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-40">
                {p.oauthLoading === 'github' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>💻</span>}
                <span>GitHub</span>
              </button>
            )}
            {p.oauthProviders.google && (
              <button type="button" onClick={() => p.onOAuthLogin('google')} disabled={Boolean(p.oauthLoading) || p.loading || !p.isConnected} className="py-2 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-40">
                {p.oauthLoading === 'google' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>🌐</span>}
                <span>Google</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="text-center pt-1">
        <button type="button" onClick={() => p.onSwitchAuthMode(!p.isRegister)} className="text-xs text-white/55 hover:text-white transition">
          {p.isRegister ? (
            <>{t(p.language, 'haveAccountLogin')} <span className="font-bold text-rose-400">{t(p.language, 'loginBtn')}</span></>
          ) : (
            <>{t(p.language, 'noAccountRegister')} <span className="font-bold text-rose-400">{t(p.language, 'registerBtn')}</span></>
          )}
        </button>
      </div>
    </>
  );
};
