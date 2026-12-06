import React, { useState } from 'react';
import type { AdminSystemFormController } from '../useAdminSystemForm';
import { WorkspaceCard } from '../../ui/WorkspaceShell';

interface SystemEmailSectionProps {
  form: AdminSystemFormController;
  onTestSmtp: (
    toEmail?: string,
    smtpConfig?: {
      smtpHost?: string;
      smtpPort?: number;
      smtpSecure?: boolean;
      smtpUser?: string;
      smtpPass?: string;
      smtpFrom?: string;
      mailRelayUrl?: string;
      mailRelaySecret?: string;
    }
  ) => Promise<{ ok: boolean; message: string }>;
}

export const SystemEmailSection: React.FC<SystemEmailSectionProps> = ({ form, onTestSmtp }) => {
  const { fields, setIsSystemDirty } = form;
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpTestTo, setSmtpTestTo] = useState('');
  const [smtpTestBusy, setSmtpTestBusy] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  return (
    <WorkspaceCard
      title="E-Posta Doğrulama (6 Haneli OTP) & SMTP / HTTPS Mail Relay"
      subtitle="Açıldığında yeni kayıtlarda e-postaya 6 haneli doğrulama kodu gönderilir."
      headerRight={
        <button
          type="button"
          onClick={() => {
            fields.setSysRequireEmailVerif(!fields.sysRequireEmailVerif);
            setIsSystemDirty(true);
          }}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
            fields.sysRequireEmailVerif ? 'bg-emerald-500' : 'bg-white/15'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              fields.sysRequireEmailVerif ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      }
    >
      <div className="space-y-3">
        {fields.sysRequireEmailVerif && !fields.sysMailRelayUrl.trim() && !fields.sysSmtpHost.trim() && (
          <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs">
            ⚠️ E-posta doğrulaması açık ancak ne <b>SMTP Host</b> ne de <b>HTTPS Mail Relay URL</b> girilmiş. Kayıt sırasında OTP gönderilebilmesi için ikisinden birini doldurup kaydedin.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={fields.sysSmtpHost}
            onChange={(e) => {
              fields.setSysSmtpHost(e.target.value);
              setIsSystemDirty(true);
            }}
            placeholder="SMTP Host (örn: smtp.gmail.com)"
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={fields.sysSmtpPort}
              onChange={(e) => {
                fields.setSysSmtpPort(Number(e.target.value));
                setIsSystemDirty(true);
              }}
              placeholder="587"
              className="w-20 px-2.5 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
            />
            <label className="flex items-center gap-1.5 text-[11px] text-white/75 cursor-pointer">
              <input
                type="checkbox"
                checked={fields.sysSmtpSecure}
                onChange={(e) => {
                  fields.setSysSmtpSecure(e.target.checked);
                  setIsSystemDirty(true);
                }}
                className="rounded border-white/20 bg-black/40"
              />
              SSL (465)
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={fields.sysSmtpUser}
            onChange={(e) => {
              fields.setSysSmtpUser(e.target.value);
              setIsSystemDirty(true);
            }}
            placeholder="SMTP Kullanıcı / E-Posta"
            className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
          />
          <div className="flex items-center gap-1.5">
            <input
              type={showSmtpPass ? 'text' : 'password'}
              value={fields.sysSmtpPass}
              onChange={(e) => {
                fields.setSysSmtpPass(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="SMTP Şifre / Uygulama Şifresi"
              className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
            <button
              type="button"
              onClick={() => setShowSmtpPass((v) => !v)}
              className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/75"
            >
              {showSmtpPass ? 'Gizle' : 'Göster'}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-white/10 space-y-2">
          <div className="text-[11px] font-semibold text-cyan-300 uppercase tracking-wider">
            HTTPS Mail Relay (Opsiyonel — SMTP Port Engeli Varsa)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="url"
              value={fields.sysMailRelayUrl}
              onChange={(e) => {
                fields.setSysMailRelayUrl(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="https://yahyakemalokutan.com/mail-relay.php"
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
            />
            <input
              type="password"
              value={fields.sysMailRelaySecret}
              onChange={(e) => {
                fields.setSysMailRelaySecret(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="Relay Gizli Anahtarı (X-Relay-Secret)"
              className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={fields.sysSmtpFrom}
            onChange={(e) => {
              fields.setSysSmtpFrom(e.target.value);
              setIsSystemDirty(true);
            }}
            placeholder="Gönderen E-Posta (örn: noreply@yahyakemalokutan.com)"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
          />
          <input
            type="email"
            value={smtpTestTo}
            onChange={(e) => setSmtpTestTo(e.target.value)}
            placeholder="Test alıcı e-posta..."
            className="w-48 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-emerald-400"
          />
          <button
            type="button"
            disabled={smtpTestBusy}
            onClick={async () => {
              setSmtpTestBusy(true);
              setSmtpTestResult(null);
              const res = await onTestSmtp(smtpTestTo || fields.sysSmtpUser, {
                smtpHost: fields.sysSmtpHost,
                smtpPort: fields.sysSmtpPort,
                smtpSecure: fields.sysSmtpSecure,
                smtpUser: fields.sysSmtpUser,
                smtpPass: fields.sysSmtpPass,
                smtpFrom: fields.sysSmtpFrom,
                mailRelayUrl: fields.sysMailRelayUrl,
                mailRelaySecret: fields.sysMailRelaySecret,
              });
              setSmtpTestBusy(false);
              setSmtpTestResult(res);
            }}
            className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition shrink-0 disabled:opacity-50"
          >
            {smtpTestBusy ? 'Gönderiliyor...' : 'Test Maili Gönder'}
          </button>
        </div>

        {smtpTestResult && (
          <div
            className={`px-3 py-2 rounded-xl text-xs border ${
              smtpTestResult.ok
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
            }`}
          >
            {smtpTestResult.message}
          </div>
        )}
      </div>
    </WorkspaceCard>
  );
};
