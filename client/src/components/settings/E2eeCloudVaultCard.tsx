import React, { useCallback, useEffect, useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  deleteE2eeVaultFromServer,
  fetchE2eeVaultStatus,
  restoreE2eeVaultFromServer,
  uploadE2eeVaultToServer,
} from '../../utils/e2ee';
import { appConfirm } from '../../utils/appDialogs';

export const E2eeCloudVaultCard: React.FC = () => {
  const { currentUser } = useAuth();
  const { currentServerHost } = useAuth();
  const { socket } = useWorkspace();
  const [hasVault, setHasVault] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  const [vaultHint, setVaultHint] = useState<string | null>(null);
  const [savePass, setSavePass] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    const meta = await fetchE2eeVaultStatus(currentServerHost);
    setHasVault(meta.hasVault);
    setUpdatedAt(meta.updatedAt || null);
    setVaultHint(meta.hint || null);
    setLoadingStatus(false);
  }, [currentServerHost]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  if (!currentUser?.username) return null;

  const handleUploadVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setBusy(true);
    const res = await uploadE2eeVaultToServer(
      currentServerHost,
      currentUser.username,
      savePass,
      hint.trim() || undefined
    );
    setBusy(false);
    if (!res.ok) {
      setStatusMsg({ type: 'error', text: res.error || 'Bulut kasasına kaydedilemedi.' });
      return;
    }
    setSavePass('');
    setHint('');
    setStatusMsg({
      type: 'success',
      text: 'Zero-Knowledge şifreli E2EE anahtar kasanız buluta kaydedildi.',
    });
    void refreshStatus();
  };

  const handleRestoreVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setBusy(true);
    const res = await restoreE2eeVaultFromServer(
      currentServerHost,
      currentUser.username,
      restorePass
    );
    setBusy(false);
    if (!res.ok) {
      setStatusMsg({ type: 'error', text: res.error || 'Bulut kasası açılamadı.' });
      return;
    }
    if (res.publicKeyJwk) {
      socket?.emit('e2ee_publish_key', { publicKey: JSON.stringify(res.publicKeyJwk) });
    }
    setRestorePass('');
    setStatusMsg({
      type: 'success',
      text: 'E2EE anahtarınız bulut kasasından geri yüklendi ve doğrulandı!',
    });
  };

  const handleDeleteVault = async () => {
    const confirmed = await appConfirm({
      title: 'Bulut E2EE Kasasını Sil',
      message: 'Sunucudaki şifreli E2EE anahtar kasası kalıcı olarak silinsin mi?',
      confirmLabel: 'Kasayı Sil',
      cancelLabel: 'Vazgeç',
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    const res = await deleteE2eeVaultFromServer(currentServerHost);
    setBusy(false);
    if (!res.ok) {
      setStatusMsg({ type: 'error', text: res.error || 'Kasa silinemedi.' });
      return;
    }
    setStatusMsg({ type: 'success', text: 'Bulut E2EE kasası silindi.' });
    void refreshStatus();
  };

  return (
    <div className="p-4 rounded-2xl bg-white/[0.04] border border-sky-500/20 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-sky-300">
            <Cloud className="w-4 h-4 text-sky-400" />
            <span>Zero-Knowledge E2EE Bulut Kasası</span>
          </div>
          <p className="text-[11px] text-white/55 mt-0.5">
            Anahtarlarınız yalnızca cihazınızda PBKDF2-SHA256 + AES-256-GCM ile şifrelenir. Sunucu hiçbir zaman ham anahtara veya parolanıza erişemez.
          </p>
        </div>
        {loadingStatus ? (
          <Loader2 className="w-4 h-4 animate-spin text-white/40" />
        ) : hasVault ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-bold text-emerald-300">
            <ShieldCheck className="w-3 h-3" />
            Kasa Aktif {updatedAt ? `(${new Date(updatedAt).toLocaleDateString('tr-TR')})` : ''}
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] text-white/55">
            Kayıtlı Kasa Yok
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <form
          onSubmit={handleUploadVault}
          className="p-3 rounded-xl bg-black/25 border border-white/10 space-y-2"
        >
          <div className="text-xs font-semibold text-white">Buluta Şifreli Kaydet / Güncelle</div>
          <input
            type="password"
            required
            value={savePass}
            onChange={(e) => setSavePass(e.target.value)}
            placeholder="Kasa kurtarma parolası (en az 6 kar.)"
            className="w-full bg-black/30 border border-white/10 text-white text-xs rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500"
          />
          <input
            type="text"
            maxLength={60}
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="İsteğe bağlı parola ipucu (örn: mavi defter)"
            className="w-full bg-black/30 border border-white/10 text-white text-xs rounded-xl px-3 py-1.5 outline-none focus:ring-2 focus:ring-sky-500"
          />
          <button
            type="submit"
            disabled={busy || savePass.trim().length < 6}
            className="px-3.5 py-1.5 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition"
          >
            <CloudUpload className="w-3.5 h-3.5" /> Buluta Yedekle
          </button>
        </form>

        <form
          onSubmit={handleRestoreVault}
          className="p-3 rounded-xl bg-black/25 border border-white/10 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">Buluttan Geri Yükle</span>
            {hasVault && (
              <button
                type="button"
                disabled={busy}
                onClick={handleDeleteVault}
                className="text-[11px] text-rose-300 hover:underline inline-flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Sil
              </button>
            )}
          </div>
          {vaultHint && (
            <div className="text-[11px] text-amber-200/80 bg-amber-500/10 border border-amber-400/20 px-2.5 py-1 rounded-lg">
              İpucu: {vaultHint}
            </div>
          )}
          <input
            type="password"
            required
            disabled={!hasVault}
            value={restorePass}
            onChange={(e) => setRestorePass(e.target.value)}
            placeholder={hasVault ? 'Kasa parolanızı girin...' : 'Önce bulut kasası oluşturun'}
            className="w-full bg-black/30 border border-white/10 text-white text-xs rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-45"
          />
          <button
            type="submit"
            disabled={busy || !hasVault || !restorePass.trim()}
            className="px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 transition"
          >
            <CloudDownload className="w-3.5 h-3.5" /> Kasadan Çöz &amp; Yükle
          </button>
        </form>
      </div>

      {statusMsg && (
        <div
          className={`text-xs px-3 py-2 rounded-xl border ${
            statusMsg.type === 'success'
              ? 'bg-emerald-400/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/15 border-red-500/30 text-red-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}
    </div>
  );
};
