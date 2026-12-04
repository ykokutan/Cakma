import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { authFetch } from '../../utils/authFetch';
import { formatAdminBytes } from '../../utils/adminHelpers';
import { appToast } from '../../utils/appDialogs';

interface WatchdogAlertItem {
  ts: string;
  level: 'info' | 'warn';
  code: string;
  message: string;
}

interface HealthWatchdogSnapshot {
  status: 'healthy' | 'degraded';
  lastCheckAt: string | null;
  eventLoopLagMs: number;
  heapUsedMb: number;
  walBytes: number;
  walCheckpointsRun: number;
  ghostVoiceSweptTotal: number;
  alerts: WatchdogAlertItem[];
}

interface RelationalIndexStats {
  servers: number;
  channels: number;
  members: number;
  walBytes: number;
}

interface AdminWatchdogCardProps {
  currentServerHost: string;
}

export const AdminWatchdogCard: React.FC<AdminWatchdogCardProps> = ({ currentServerHost }) => {
  const [watchdog, setWatchdog] = useState<HealthWatchdogSnapshot | null>(null);
  const [relational, setRelational] = useState<RelationalIndexStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<'checkpoint' | 'sweep' | 'backup' | null>(null);

  const fetchWatchdogStatus = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch(currentServerHost, '/api/health');
      const data = await resp.json().catch(() => null);
      if (resp.ok && data) {
        if (data.watchdog) setWatchdog(data.watchdog as HealthWatchdogSnapshot);
        if (data.relationalIndex) setRelational(data.relationalIndex as RelationalIndexStats);
      }
    } catch {
      // ignore transient poll failure
    } finally {
      setLoading(false);
    }
  }, [currentServerHost]);

  useEffect(() => {
    void fetchWatchdogStatus();
  }, [fetchWatchdogStatus]);

  const handleWalCheckpoint = async () => {
    setBusyAction('checkpoint');
    try {
      const resp = await authFetch(currentServerHost, '/api/admin/watchdog/checkpoint', {
        method: 'POST',
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        appToast(data?.error || 'WAL checkpoint başarısız.', 'error');
        return;
      }
      appToast(
        `WAL checkpoint tamamlandı (${data.checkpoint?.checkpointed ?? 0} sayfa yazıldı).`,
        'success'
      );
      await fetchWatchdogStatus();
    } catch {
      appToast('WAL checkpoint isteği gönderilemedi.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSweepVoice = async () => {
    setBusyAction('sweep');
    try {
      const resp = await authFetch(currentServerHost, '/api/admin/watchdog/sweep-voice', {
        method: 'POST',
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        appToast(data?.error || 'Hayalet ses taraması başarısız.', 'error');
        return;
      }
      if (data.snapshot) setWatchdog(data.snapshot as HealthWatchdogSnapshot);
      appToast('Watchdog sağlık & hayalet ses oturumu kontrolü tamamlandı.', 'success');
    } catch {
      appToast('Hayalet ses temizleme isteği gönderilemedi.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadSqliteBackup = async () => {
    setBusyAction('backup');
    try {
      const resp = await authFetch(currentServerHost, '/api/admin/backup/sqlite');
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        appToast(err?.error || 'SQLite yedeği indirilemedi.', 'error');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cakma-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      appToast('SQLite veritabanı anlık yedeği indirildi.', 'success');
    } catch {
      appToast('SQLite yedeği indirilirken hata oluştu.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const statusHealthy = !watchdog || watchdog.status === 'healthy';
  const walBytes = watchdog?.walBytes ?? relational?.walBytes ?? 0;

  return (
    <div className="p-5 rounded-2xl ios-glass-card border border-white/10 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            Watchdog &amp; SQLite Bakım Konsolu
          </h3>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border ${
              statusHealthy
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
            }`}
          >
            {statusHealthy ? (
              <ShieldCheck className="w-3 h-3" />
            ) : (
              <AlertTriangle className="w-3 h-3" />
            )}
            <span>{statusHealthy ? 'Sağlıklı' : 'Uyarı'}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => void fetchWatchdogStatus()}
          disabled={loading}
          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-white/75 flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Yenile</span>
        </button>
      </div>

      {/* Live Watchdog & Relational SQLite Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
          <div className="text-[10px] text-white/45 uppercase">WAL Günlüğü</div>
          <div className="font-mono font-bold text-cyan-300 mt-0.5">{formatAdminBytes(walBytes)}</div>
          <div className="text-[10px] text-white/40 mt-0.5">
            Checkpoint: {watchdog?.walCheckpointsRun ?? 0}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
          <div className="text-[10px] text-white/45 uppercase">İlişkisel İndeks</div>
          <div className="font-mono font-bold text-emerald-300 mt-0.5">
            {relational?.servers ?? 0}S / {relational?.channels ?? 0}K / {relational?.members ?? 0}Ü
          </div>
          <div className="text-[10px] text-white/40 mt-0.5">Sunucu · Kanal · Üye</div>
        </div>
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
          <div className="text-[10px] text-white/45 uppercase">Event Loop / Heap</div>
          <div className="font-mono font-bold text-white mt-0.5">
            {watchdog?.eventLoopLagMs ?? 0} ms · {watchdog?.heapUsedMb ?? 0} MB
          </div>
          <div className="text-[10px] text-white/40 mt-0.5">Anlık V8 &amp; Döngü</div>
        </div>
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
          <div className="text-[10px] text-white/45 uppercase">Hayalet Ses Temizliği</div>
          <div className="font-mono font-bold text-indigo-300 mt-0.5">
            {watchdog?.ghostVoiceSweptTotal ?? 0} oturum
          </div>
          <div className="text-[10px] text-white/40 mt-0.5">Otomatik Sweep</div>
        </div>
      </div>

      {/* Maintenance Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleWalCheckpoint()}
          className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
        >
          <Database className="w-3.5 h-3.5" />
          <span>{busyAction === 'checkpoint' ? 'Çalıştırılıyor...' : 'WAL Checkpoint Çalıştır'}</span>
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleSweepVoice()}
          className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/35 text-indigo-200 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>{busyAction === 'sweep' ? 'Taranıyor...' : 'Hayalet Sesleri Temizle'}</span>
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleDownloadSqliteBackup()}
          className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{busyAction === 'backup' ? 'Hazırlanıyor...' : 'SQLite Yedeği İndir (.sqlite)'}</span>
        </button>
      </div>

      {/* Recent Watchdog Alerts */}
      {watchdog && watchdog.alerts.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <div className="text-[10px] font-bold uppercase tracking-wider text-white/50 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" />
            Son Watchdog Kayıtları
          </div>
          <div className="max-h-32 overflow-y-auto space-y-1">
            {watchdog.alerts.slice(-5).reverse().map((al, idx) => (
              <div
                key={`${al.ts}-${idx}`}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/30 border border-white/5 text-[11px]"
              >
                <span className={al.level === 'warn' ? 'text-amber-300' : 'text-white/80'}>
                  [{al.code}] {al.message}
                </span>
                <span className="text-[10px] font-mono text-white/40 shrink-0">
                  {new Date(al.ts).toLocaleTimeString('tr-TR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
