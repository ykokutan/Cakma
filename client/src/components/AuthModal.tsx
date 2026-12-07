import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, LogIn, UserPlus } from 'lucide-react';
import { LIGHT_THEMES } from '../context/socketContextTypes';
import { useAuth } from '../context/AuthContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useNetworkPing } from '../context/NetworkMetricsContext';
import { t } from '../utils/i18n';
import { normalizeOtpInput, validateEmail, validateUsername } from '../utils/authValidation';
import { TwoFactorForm } from './auth/TwoFactorForm';
import { ForgotPasswordForm } from './auth/ForgotPasswordForm';
import { QrLoginPanel } from './auth/QrLoginPanel';
import { AuthHeroShowcaseAside, AuthServerWidget, AuthTopControlsBar } from './auth/AuthHeroAndServerWidget';
import { AuthCredentialsFormBody } from './auth/AuthCredentialsFormBody';
import { loginWithPasskey } from '../utils/webauthn';
import { isTauriRuntime } from '../utils/authFetch';
import { fetchOAuthProviders, runOAuthPopupAndPoll, type OAuthProvidersAvailability } from '../utils/oauthClient';
import type { VerifiedProviderId } from '../types';
import { LegalDocumentsModal } from './LegalDocumentsModal';
import { LEGAL_DOCUMENTS_VERSION, type LegalDocumentId } from '../data/legalDocuments';

interface AuthModalProps {
  onClose: () => void;
  forced?: boolean;
}

const LAST_USERNAME_KEY = 'dc_last_login_user';

function readSavedUsername(): string {
  try { return localStorage.getItem(LAST_USERNAME_KEY) || ''; } catch { return ''; }
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose, forced = false }) => {
  const {
    login,
    verify2faLogin,
    register,
    requestRegisterChallenge,
    sendRegisterEmailCode,
    requestPasswordResetCode,
    confirmPasswordReset,
    currentServerHost,
    isDedicatedServer,
    connectToDedicatedServer,
    resetToMainServer,
    language,
    setLanguage,
    uiTheme,
    setUiTheme,
    connectionState,
    maintenanceStatus,
    loginWithSessionToken,
  } = useAuth();
  const ping = useNetworkPing();
  const modalRef = useRef<HTMLDivElement>(null);
  const [legalModalDoc, setLegalModalDoc] = useState<LegalDocumentId | null>(null);
  useFocusTrap(modalRef, true, forced || legalModalDoc ? undefined : onClose);

  const [savedInitialUser] = useState<string>(() => readSavedUsername());
  const [isRegister, setIsRegister] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [username, setUsername] = useState(savedInitialUser);
  const [rememberUsername, setRememberUsername] = useState<boolean>(() => Boolean(savedInitialUser));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [avatar, setAvatar] = useState('🛡️');
  const [inviteCode, setInviteCode] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [requireEmailVerif, setRequireEmailVerif] = useState(false);
  const [emailCodeSending, setEmailCodeSending] = useState(false);
  const [emailCodeCooldown, setEmailCodeCooldown] = useState(0);
  const [emailCodeFeedback, setEmailCodeFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [challengeToken, setChallengeToken] = useState('');
  const [challengeQuestion, setChallengeQuestion] = useState('');
  const [challengeAnswer, setChallengeAnswer] = useState('');
  const [inviteOnlyMode, setInviteOnlyMode] = useState(false);
  const [strongPolicyMode, setStrongPolicyMode] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [errorKey, setErrorKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pending2faToken, setPending2faToken] = useState<string | null>(null);
  const [twoFaMode, setTwoFaMode] = useState<'totp' | 'backup'>('totp');
  const [totpCode, setTotpCode] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [qrLoginMode, setQrLoginMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetCodeSent, setResetCodeSent] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetFeedback, setResetFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetSuccessNotice, setResetSuccessNotice] = useState('');
  const [showServerSwitch, setShowServerSwitch] = useState(false);
  const [customServerInput, setCustomServerInput] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [oauthProviders, setOauthProviders] = useState<OAuthProvidersAvailability>({
    steam: true,
    github: false,
    google: false,
    registrationEnabled: true,
    inviteOnly: false,
  });
  const [oauthLoading, setOauthLoading] = useState<VerifiedProviderId | null>(null);
  const [oauthNeedsInvite, setOauthNeedsInvite] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchOAuthProviders(currentServerHost).then((p) => { if (active) setOauthProviders(p); });
    return () => { active = false; };
  }, [currentServerHost]);

  const isLightTheme = uiTheme !== 'custom' && LIGHT_THEMES.has(uiTheme);
  const usernameCheck = validateUsername(username);
  const emailValid = validateEmail(email);
  const resetEmailValid = validateEmail(resetEmail);
  const isConnected = connectionState === 'connected';

  const triggerError = (msg: string) => { setErrorMessage(msg); setErrorKey((k) => k + 1); };
  const handleKeyModifiers = (e: React.KeyboardEvent | React.MouseEvent) => {
    if (typeof e.getModifierState === 'function') setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const loadChallenge = async () => {
    const ch = await requestRegisterChallenge();
    if (ch) {
      setChallengeToken(ch.token);
      setChallengeQuestion(ch.question);
      setChallengeAnswer('');
      setInviteOnlyMode(ch.inviteOnly);
      setStrongPolicyMode(ch.requireStrongPasswords);
      setRequireEmailVerif(Boolean(ch.requireEmailVerification));
    }
  };

  useEffect(() => {
    if (emailCodeCooldown <= 0) return;
    const timer = window.setTimeout(() => setEmailCodeCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [emailCodeCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setTimeout(() => setResetCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resetCooldown]);

  useEffect(() => {
    if (isRegister && connectionState === 'connected') void loadChallenge();
  }, [isRegister, connectionState]);

  const persistRememberedUser = (loggedInUsername: string) => {
    try {
      if (rememberUsername && loggedInUsername.trim()) localStorage.setItem(LAST_USERNAME_KEY, loggedInUsername.trim());
      else localStorage.removeItem(LAST_USERNAME_KEY);
    } catch { /* ignore */ }
  };

  const openForgotMode = () => {
    setForgotMode(true);
    setQrLoginMode(false);
    setIsRegister(false);
    setErrorMessage('');
    setPending2faToken(null);
    setResetFeedback(null);
    setResetSuccessNotice('');
    if (!resetEmail && username.includes('@')) setResetEmail(username.trim());
  };

  const exitForgotMode = () => {
    setForgotMode(false);
    setErrorMessage('');
    setResetFeedback(null);
    setResetCode('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setResetCodeSent(false);
    setShowResetPassword(false);
  };

  const handlePasskeyLogin = async () => {
    if (passkeyLoading || loading || !isConnected) return;
    setErrorMessage('');
    setPasskeyLoading(true);
    const res = await loginWithPasskey(currentServerHost, username.trim() || undefined);
    setPasskeyLoading(false);
    if (!res.success || !res.token) { triggerError(res.error || 'Passkey ile giriş yapılamadı.'); return; }
    loginWithSessionToken(res.token, res.mediaToken);
  };

  const handleOAuthLogin = async (provider: VerifiedProviderId) => {
    if (oauthLoading || loading || passkeyLoading || !isConnected) return;
    setErrorMessage('');
    setOauthNeedsInvite(false);
    setOauthLoading(provider);
    try {
      const outcome = await runOAuthPopupAndPoll(currentServerHost, { provider, intent: 'login', inviteCode: inviteCode.trim() || undefined });
      if (!outcome.ok) {
        if (outcome.code === 'INVITE_REQUIRED') setOauthNeedsInvite(true);
        triggerError(outcome.error || `${provider.toUpperCase()} ile giriş yapılamadı.`);
        return;
      }
      if (outcome.status === 'requires_2fa' && outcome.pending2faToken) {
        setPending2faToken(outcome.pending2faToken);
        setTwoFaMode('totp');
        setTotpCode('');
        return;
      }
      if (outcome.token) {
        if (outcome.username) persistRememberedUser(outcome.username);
        loginWithSessionToken(outcome.token, outcome.mediaToken);
        onClose();
      }
    } finally {
      setOauthLoading(null);
    }
  };

  const handleSendResetCode = async () => {
    setErrorMessage('');
    setResetFeedback(null);
    if (!resetEmailValid) { triggerError('Lütfen geçerli bir kayıtlı e-posta adresi girin.'); return; }
    if (resetSending || resetCooldown > 0 || !isConnected) return;
    setResetSending(true);
    try {
      const res = await requestPasswordResetCode(resetEmail.trim());
      if (res.success) {
        setResetCodeSent(true);
        setResetCooldown(60);
        setResetFeedback({ ok: true, text: res.message || 'Şifre sıfırlama kodu e-posta adresinize gönderildi.' });
      } else {
        setResetFeedback({ ok: false, text: res.error || 'Sıfırlama kodu gönderilemedi.' });
      }
    } catch {
      setResetFeedback({ ok: false, text: 'Sunucu ile bağlantı kurulamadı.' });
    } finally {
      setResetSending(false);
    }
  };

  const handleSendEmailCode = async () => {
    if (!emailValid || emailCodeSending || emailCodeCooldown > 0 || !isConnected) return;
    setEmailCodeSending(true);
    setEmailCodeFeedback(null);
    const res = await sendRegisterEmailCode(email.trim());
    setEmailCodeSending(false);
    if (res.success) {
      setEmailCodeCooldown(60);
      setEmailCodeFeedback({ ok: true, text: res.message || 'Doğrulama kodu gönderildi.' });
    } else {
      setEmailCodeFeedback({ ok: false, text: res.error || 'Kod gönderilemedi.' });
    }
  };

  const handleServerConnect = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = customServerInput.replace(/^https?:\/\//, '').trim();
    if (!cleaned) return;
    connectToDedicatedServer(cleaned);
  };

  const switchAuthMode = (registerMode: boolean) => {
    setIsRegister(registerMode);
    setForgotMode(false);
    setQrLoginMode(false);
    setErrorMessage('');
    setResetFeedback(null);
    setResetSuccessNotice('');
    setConfirmPassword('');
    setPending2faToken(null);
    setTotpCode('');
    setAcceptedTerms(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setResetSuccessNotice('');
    if (!isConnected) { triggerError('Sunucuya henüz bağlanılmadı. Lütfen bağlantının kurulmasını bekleyin.'); return; }

    if (forgotMode) {
      if (!resetCodeSent) { await handleSendResetCode(); return; }
      if (!resetEmailValid) { triggerError('Lütfen geçerli bir e-posta adresi girin.'); return; }
      const cleanedResetCode = normalizeOtpInput(resetCode, 6);
      if (cleanedResetCode.length !== 6) { triggerError('Lütfen e-postanıza gelen 6 haneli sıfırlama kodunu eksiksiz girin.'); return; }
      if (!resetNewPassword) { triggerError('Lütfen yeni şifrenizi girin.'); return; }
      if (resetNewPassword !== resetConfirmPassword) { triggerError('Yeni şifre ve tekrar alanı birbiriyle eşleşmiyor.'); return; }
      setLoading(true);
      try {
        const res = await confirmPasswordReset(resetEmail.trim(), cleanedResetCode, resetNewPassword);
        if (res.success) {
          exitForgotMode();
          setPassword('');
          setResetSuccessNotice(res.message || 'Şifreniz başarıyla sıfırlandı. Yeni şifrenizle giriş yapabilirsiniz.');
        } else triggerError(res.error || 'Şifre sıfırlanamadı.');
      } catch {
        triggerError('Sunucu ile bağlantı kurulamadı.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (pending2faToken) {
      const cleaned2fa = twoFaMode === 'totp' ? normalizeOtpInput(totpCode, 6) : totpCode.trim();
      if (twoFaMode === 'totp' && cleaned2fa.length !== 6) { triggerError('Lütfen Authenticator uygulamanızdaki 6 haneli doğrulama kodunu eksiksiz girin.'); return; }
      if (!cleaned2fa) { triggerError('Lütfen doğrulama veya yedek kurtarma kodunu girin.'); return; }
      setLoading(true);
      try {
        const res = await verify2faLogin(pending2faToken, cleaned2fa);
        if (res.success) { persistRememberedUser(username); onClose(); }
        else triggerError(res.error || '2FA doğrulaması başarısız oldu.');
      } catch {
        triggerError('Sunucu ile bağlantı kurulamadı.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (isRegister) {
      if (!usernameCheck.valid) { triggerError(usernameCheck.reason || 'Geçerli bir kullanıcı adı girin.'); return; }
      if (!emailValid) { triggerError('Lütfen geçerli bir e-posta adresi girin.'); return; }
      if (password !== confirmPassword) { triggerError('Girdiğiniz şifreler eşleşmiyor. Lütfen kontrol edin.'); return; }
      if (!acceptedTerms) { triggerError('Kayıt olmak için Kullanıcı Sözleşmesi, Gizlilik Politikası ve KVKK Aydınlatma Metni\'ni kabul etmelisiniz.'); return; }
      if (requireEmailVerif && normalizeOtpInput(emailCode, 6).length !== 6) { triggerError('Lütfen e-postanıza gelen 6 haneli doğrulama kodunu eksiksiz girin.'); return; }
      if (!challengeToken || !challengeAnswer.trim()) { triggerError('Lütfen güvenlik doğrulaması sorusunu yanıtlayın.'); return; }
      setLoading(true);
      try {
        const res = await register({
          username: username.trim(), email: email.trim(), password, avatar,
          inviteCode: inviteCode.trim() || undefined, emailCode: emailCode.trim() || undefined,
          challengeToken, challengeAnswer: challengeAnswer.trim(), honeypot,
          acceptedTerms: true, acceptedTermsVersion: LEGAL_DOCUMENTS_VERSION,
        });
        if (res.success) { persistRememberedUser(username); onClose(); }
        else { triggerError(res.error || 'Kayıt başarısız oldu.'); void loadChallenge(); }
      } catch {
        triggerError('Sunucu ile bağlantı kurulamadı.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const res = await login(username.trim(), password);
      if (res.success) { persistRememberedUser(username); onClose(); }
      else if (res.requires2fa && res.pending2faToken) { setPending2faToken(res.pending2faToken); setTwoFaMode('totp'); setTotpCode(''); }
      else triggerError(res.error || 'Giriş başarısız oldu.');
    } catch {
      triggerError('Sunucu ile bağlantı kurulamadı.');
    } finally {
      setLoading(false);
    }
  };

  const statusDotClass = connectionState === 'connected' ? 'bg-emerald-400 animate-pulse' : connectionState === 'reconnecting' ? 'bg-amber-400 animate-pulse' : 'bg-rose-500';
  const statusLabel = connectionState === 'connected' ? 'Çevrimiçi' : connectionState === 'reconnecting' ? 'Bağlanıyor...' : 'Bağlantı Yok';
  const heroTitle = pending2faToken ? 'İki Faktörlü Koruma' : forgotMode ? t(language, 'forgotPasswordTitle') : isRegister ? t(language, 'registerTitle') : t(language, 'loginTitle');
  const heroSubtitle = pending2faToken
    ? 'Hesap güvenliğin için tek kullanımlık doğrulama kodunu onaylayarak devam et.'
    : forgotMode ? t(language, 'forgotPasswordSubtitle') : isRegister ? t(language, 'registerSubtitle') : t(language, 'loginSubtitle');
  const outerClass = forced
    ? 'relative w-full h-full overflow-y-auto flex justify-center p-3 sm:p-6'
    : `fixed inset-x-0 bottom-0 ${isTauriRuntime() ? 'top-9' : 'top-0'} z-50 bg-black/75 backdrop-blur-2xl overflow-y-auto flex justify-center p-4`;

  const serverWidgetProps = {
    language, currentServerHost, isDedicatedServer, connectionState, ping, statusDotClass, statusLabel,
    showServerSwitch, setShowServerSwitch, customServerInput, setCustomServerInput,
    onServerConnect: handleServerConnect, onResetToMainServer: resetToMainServer,
  };

  return (
    <div className={outerClass}>
      {forced && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
          <div className="auth-orb-float absolute -top-24 -left-24 w-96 h-96 rounded-full bg-indigo-500/15 blur-3xl" />
          <div className="auth-orb-float absolute -bottom-28 -right-24 w-96 h-96 rounded-full bg-emerald-500/12 blur-3xl" style={{ animationDelay: '-5.5s' }} />
          <div className="auth-orb-float absolute top-1/3 left-1/2 w-72 h-72 rounded-full bg-rose-500/10 blur-3xl" style={{ animationDelay: '-2.5s' }} />
        </div>
      )}

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={heroTitle}
        className={`relative my-auto w-full ${forced ? 'max-w-[1040px]' : 'max-w-[480px]'} bg-[#070b15]/92 border border-white/12 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)] backdrop-blur-2xl rounded-[28px] overflow-hidden animate-spring-in`}
      >
        <div className={forced ? 'grid grid-cols-1 lg:grid-cols-12' : 'flex flex-col'}>
          {forced && <AuthHeroShowcaseAside heroTitle={heroTitle} heroSubtitle={heroSubtitle} serverWidget={<AuthServerWidget compact={false} {...serverWidgetProps} />} />}

          <div className={forced ? 'lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between bg-black/20' : 'p-5 sm:p-6 flex flex-col'}>
            <div>
              <AuthTopControlsBar
                forced={forced}
                currentServerHost={currentServerHost}
                isConnected={isConnected}
                statusDotClass={statusDotClass}
                statusLabel={statusLabel}
                language={language}
                setLanguage={setLanguage}
                isLightTheme={isLightTheme}
                onToggleTheme={() => setUiTheme(isLightTheme ? 'vision-dark' : 'pearl-white')}
                onClose={onClose}
              />

              <div className="mt-4">
                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  {pending2faToken ? 'İki Faktörlü Doğrulama (2FA)' : forgotMode ? t(language, 'forgotPasswordTitle') : isRegister ? t(language, 'registerTitle') : t(language, 'loginTitle')}
                </h2>
                <p className="text-xs text-white/50 mt-0.5">
                  {pending2faToken ? 'Oturumu tamamlamak için doğrulama kodunuzu girin' : forgotMode ? t(language, 'forgotPasswordSubtitle') : isRegister ? t(language, 'registerSubtitle') : t(language, 'loginSubtitle')}
                </p>
              </div>

              {maintenanceStatus?.active && (
                <div className="mt-3 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-start gap-2.5 text-amber-200 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{maintenanceStatus.message || 'Sistem şu anda planlı bakım modundadır.'}</span>
                </div>
              )}

              {!pending2faToken && !forgotMode && !qrLoginMode && (
                <div className="flex bg-white/5 p-1 rounded-2xl mt-4 border border-white/10">
                  <button type="button" onClick={() => switchAuthMode(false)} className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${!isRegister ? 'bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-md shadow-rose-500/25' : 'text-white/60 hover:text-white'}`}>
                    <LogIn className="w-3.5 h-3.5" />
                    {t(language, 'loginBtn')}
                  </button>
                  <button type="button" onClick={() => switchAuthMode(true)} className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${isRegister ? 'bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-md shadow-rose-500/25' : 'text-white/60 hover:text-white'}`}>
                    <UserPlus className="w-3.5 h-3.5" />
                    {t(language, 'registerBtn')}
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                {resetSuccessNotice && !forgotMode && (
                  <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-start gap-2.5 text-emerald-300 text-xs">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{resetSuccessNotice}</span>
                  </div>
                )}

                {errorMessage && (
                  <div key={errorKey} className="animate-shake p-3 rounded-2xl bg-red-500/15 border border-red-500/35 flex items-start gap-2.5 text-red-300 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {pending2faToken ? (
                  <TwoFactorForm
                    language={language}
                    twoFaMode={twoFaMode}
                    setTwoFaMode={setTwoFaMode}
                    totpCode={totpCode}
                    setTotpCode={setTotpCode}
                    loading={loading}
                    isConnected={isConnected}
                    onCancel={() => { setPending2faToken(null); setTotpCode(''); setErrorMessage(''); }}
                    onClearError={() => setErrorMessage('')}
                  />
                ) : forgotMode ? (
                  <ForgotPasswordForm
                    language={language}
                    resetEmail={resetEmail}
                    setResetEmail={setResetEmail}
                    resetEmailValid={resetEmailValid}
                    resetCodeSent={resetCodeSent}
                    resetSending={resetSending}
                    resetCooldown={resetCooldown}
                    resetFeedback={resetFeedback}
                    onClearFeedback={() => setResetFeedback(null)}
                    onSendResetCode={handleSendResetCode}
                    resetCode={resetCode}
                    setResetCode={setResetCode}
                    resetNewPassword={resetNewPassword}
                    setResetNewPassword={setResetNewPassword}
                    resetConfirmPassword={resetConfirmPassword}
                    setResetConfirmPassword={setResetConfirmPassword}
                    showResetPassword={showResetPassword}
                    setShowResetPassword={setShowResetPassword}
                    capsLockOn={capsLockOn}
                    onKeyModifiers={handleKeyModifiers}
                    loading={loading}
                    isConnected={isConnected}
                    onExit={exitForgotMode}
                  />
                ) : qrLoginMode ? (
                  <QrLoginPanel
                    serverHost={currentServerHost}
                    onApproved={(token, mediaToken, approvedUsername) => {
                      if (approvedUsername) persistRememberedUser(approvedUsername);
                      loginWithSessionToken(token, mediaToken);
                      onClose();
                    }}
                    onCancel={() => setQrLoginMode(false)}
                  />
                ) : (
                  <AuthCredentialsFormBody
                    language={language}
                    isRegister={isRegister}
                    isConnected={isConnected}
                    loading={loading}
                    passkeyLoading={passkeyLoading}
                    oauthLoading={oauthLoading}
                    oauthProviders={oauthProviders}
                    oauthNeedsInvite={oauthNeedsInvite}
                    avatar={avatar}
                    setAvatar={setAvatar}
                    username={username}
                    setUsername={setUsername}
                    email={email}
                    onEmailChange={(val) => { setEmail(val); setEmailCodeFeedback(null); }}
                    emailValid={emailValid}
                    requireEmailVerif={requireEmailVerif}
                    emailCode={emailCode}
                    setEmailCode={setEmailCode}
                    emailCodeSending={emailCodeSending}
                    emailCodeCooldown={emailCodeCooldown}
                    emailCodeFeedback={emailCodeFeedback}
                    onSendEmailCode={handleSendEmailCode}
                    password={password}
                    setPassword={setPassword}
                    confirmPassword={confirmPassword}
                    setConfirmPassword={setConfirmPassword}
                    showPassword={showPassword}
                    setShowPassword={setShowPassword}
                    showConfirmPassword={showConfirmPassword}
                    setShowConfirmPassword={setShowConfirmPassword}
                    capsLockOn={capsLockOn}
                    onKeyModifiers={handleKeyModifiers}
                    strongPolicyMode={strongPolicyMode}
                    rememberUsername={rememberUsername}
                    setRememberUsername={setRememberUsername}
                    inviteOnlyMode={inviteOnlyMode}
                    inviteCode={inviteCode}
                    setInviteCode={setInviteCode}
                    honeypot={honeypot}
                    setHoneypot={setHoneypot}
                    challengeQuestion={challengeQuestion}
                    challengeAnswer={challengeAnswer}
                    setChallengeAnswer={setChallengeAnswer}
                    onReloadChallenge={() => void loadChallenge()}
                    acceptedTerms={acceptedTerms}
                    setAcceptedTerms={setAcceptedTerms}
                    onOpenLegalDoc={setLegalModalDoc}
                    onOpenForgotMode={openForgotMode}
                    onPasskeyLogin={() => void handlePasskeyLogin()}
                    onOpenQrLogin={() => { setErrorMessage(''); setQrLoginMode(true); }}
                    onOAuthLogin={(prov) => void handleOAuthLogin(prov)}
                    onSwitchAuthMode={switchAuthMode}
                  />
                )}
              </form>

              <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[10px] text-white/45">
                {[
                  { id: 'terms' as const, label: 'Kullanıcı Sözleşmesi' },
                  { id: 'privacy' as const, label: 'Gizlilik Politikası' },
                  { id: 'kvkk' as const, label: 'KVKK' },
                  { id: 'community' as const, label: 'Topluluk Kuralları' },
                  { id: 'cookies' as const, label: 'Çerezler' },
                ].map((item, idx) => (
                  <React.Fragment key={item.id}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <button type="button" onClick={() => setLegalModalDoc(item.id)} className="hover:text-white transition underline-offset-2 hover:underline">
                      {item.label}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className={forced ? 'lg:hidden mt-4 pt-3 border-t border-white/10' : 'mt-4 pt-3 border-t border-white/10'}>
              <AuthServerWidget compact={true} {...serverWidgetProps} />
            </div>
          </div>
        </div>
      </div>

      <LegalDocumentsModal
        isOpen={Boolean(legalModalDoc)}
        initialDocId={legalModalDoc || 'terms'}
        onClose={() => setLegalModalDoc(null)}
        onAccept={isRegister ? () => { setAcceptedTerms(true); setLegalModalDoc(null); } : undefined}
      />
    </div>
  );
};
