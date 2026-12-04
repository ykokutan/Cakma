import React, { useEffect, useState, useCallback } from 'react';
import { QrCode, RefreshCw, ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { authFetch } from '../../utils/authFetch';

interface QrLoginPanelProps {
  serverHost: string;
  onApproved: (token: string, mediaToken?: string, username?: string) => void;
  onCancel: () => void;
}

export const QrLoginPanel: React.FC<QrLoginPanelProps> = ({
  serverHost,
  onApproved,
  onCancel,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(120);

  const initChallenge = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch(serverHost, '/api/auth/qr/init', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.challengeId) {
        setError(data?.error || 'QR oturumu başlatılamadı.');
        setLoading(false);
        return;
      }
      setChallengeId(data.challengeId);
      setCode(data.code);
      setExpiresAt(data.expiresAt);
      setSecondsLeft(Math.max(1, Math.round((data.expiresAt - Date.now()) / 1000)));
      try {
        const QRCode = await import('qrcode');
        const url = await QRCode.toDataURL(data.qrUri, { width: 176, margin: 1 });
        setQrDataUrl(url);
      } catch {
        setQrDataUrl(null);
      }
    } catch {
      setError('Sunucuya bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  }, [serverHost]);

  useEffect(() => {
    void initChallenge();
  }, [initChallenge]);

  useEffect(() => {
    if (!expiresAt) return;
    const tick = window.setInterval(() => {
      const rem = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [expiresAt]);

  useEffect(() => {
    if (!challengeId || secondsLeft <= 0) return;
    let active = true;
    const poll = window.setInterval(async () => {
      try {
        const res = await authFetch(serverHost, `/api/auth/qr/status/${encodeURIComponent(challengeId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        if (data?.status === 'approved' && data?.token) {
          window.clearInterval(poll);
          onApproved(data.token, data.mediaToken, data.username);
        } else if (data?.status === 'expired') {
          setSecondsLeft(0);
        }
      } catch {
        // retry next tick
      }
    }, 2200);
    return () => {
      active = false;
      window.clearInterval(poll);
    };
  }, [challengeId, secondsLeft, serverHost, onApproved]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <QrCode className="w-4 h-4 text-sky-400" />
          <span>QR Kod ile Hızlı Giriş</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1 text-xs text-white/60 hover:text-white transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Şifreye Dön</span>
        </button>
      </div>

      {error ? (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 space-y-2">
          <div>{error}</div>
          <button
            type="button"
            onClick={() => void initChallenge()}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold"
          >
            Tekrar Dene
          </button>
        </div>
      ) : loading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-white/60">
          <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
          <span>QR kodu hazırlanıyor...</span>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-black/35 border border-white/10 flex flex-col items-center text-center space-y-3">
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="QR Giriş Kodu"
              className="w-44 h-44 rounded-xl bg-white p-2 shadow-xl"
            />
          )}

          <div className="space-y-1">
            <div className="text-[11px] text-white/55">
              Açık bir cihazda <strong>Ayarlar → Hesap &amp; Güvenlik → Cihaz Onayla</strong> alanına bu kodu girin:
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-white/10 border border-white/15 font-mono text-base font-bold tracking-[0.22em] text-sky-300">
              {code}
            </div>
          </div>

          <div className="w-full flex items-center justify-between text-[11px] pt-1 border-t border-white/10">
            <span className="inline-flex items-center gap-1 text-emerald-300/90">
              <ShieldCheck className="w-3.5 h-3.5" />
              {secondsLeft > 0 ? `Geçerlilik: ${mins}:${secs}` : 'Süresi doldu'}
            </span>
            <button
              type="button"
              onClick={() => void initChallenge()}
              className="inline-flex items-center gap-1 text-white/70 hover:text-white font-semibold"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Yeni Kod</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
