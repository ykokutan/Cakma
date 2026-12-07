import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { authFetch } from '../../utils/authFetch';

interface VoiceMosSummary {
  sampleCount: number;
  avgMos: number;
  avgRttMs: number;
  avgJitterMs: number;
  avgLossPct: number;
  grade: 'excellent' | 'good' | 'fair' | 'poor';
}

interface VoiceMosSample {
  id: string;
  username: string;
  mos: number;
  rttMs: number;
  jitterMs: number;
  packetLossPct: number;
  transport: 'sfu' | 'p2p';
  ts: number;
}

const GRADE_LABEL: Record<VoiceMosSummary['grade'], string> = {
  excellent: 'Mükemmel',
  good: 'İyi',
  fair: 'Orta',
  poor: 'Zayıf',
};

const GRADE_BADGE_CLASS: Record<VoiceMosSummary['grade'], string> = {
  excellent: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
  good: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/35',
  fair: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
  poor: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
};

export const AdminVoiceMosCard: React.FC<{ currentServerHost: string }> = ({ currentServerHost }) => {
  const [summary, setSummary] = useState<VoiceMosSummary>({
    sampleCount: 0,
    avgMos: 4.4,
    avgRttMs: 0,
    avgJitterMs: 0,
    avgLossPct: 0,
    grade: 'excellent',
  });
  const [samples, setSamples] = useState<VoiceMosSample[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(currentServerHost, '/api/admin/telemetry/voice-mos');
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        summary?: VoiceMosSummary;
        recentSamples?: VoiceMosSample[];
      };
      if (json.ok && json.summary) {
        setSummary(json.summary);
        setSamples(Array.isArray(json.recentSamples) ? json.recentSamples : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [currentServerHost]);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry]);

  const recentBars = samples.slice(-24);

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span>Ses Kalitesi Telemetrisi (ITU-T MOS Skoru &amp; Ağ Gecikmesi)</span>
          </h4>
          <p className="text-[11px] text-white/50 mt-0.5">
            Aktif P2P Mesh &amp; LiveKit SFU görüşmelerinden toplanan gerçek zamanlı RTT, jitter ve paket kaybı metrikleri.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${GRADE_BADGE_CLASS[summary.grade]}`}
          >
            MOS {summary.avgMos.toFixed(2)} • {GRADE_LABEL[summary.grade]}
          </span>
          <button
            type="button"
            onClick={() => void loadTelemetry()}
            className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/15 border border-white/10 text-white/75 transition"
            title="MOS Verilerini Yenile"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
          <div className="text-[10px] text-white/45 uppercase font-bold">Ortalama MOS</div>
          <div className="text-lg font-extrabold text-emerald-300 font-mono">
            {summary.avgMos.toFixed(2)} <span className="text-[10px] text-white/40">/ 4.50</span>
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
          <div className="text-[10px] text-white/45 uppercase font-bold">Ortalama RTT</div>
          <div className="text-lg font-extrabold text-white font-mono">{summary.avgRttMs} ms</div>
        </div>
        <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
          <div className="text-[10px] text-white/45 uppercase font-bold">Jitter</div>
          <div className="text-lg font-extrabold text-cyan-300 font-mono">{summary.avgJitterMs} ms</div>
        </div>
        <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
          <div className="text-[10px] text-white/45 uppercase font-bold">Paket Kaybı ({summary.sampleCount} örnek)</div>
          <div className="text-lg font-extrabold text-amber-300 font-mono">%{summary.avgLossPct}</div>
        </div>
      </div>

      {recentBars.length > 0 && (
        <div className="p-3 rounded-2xl bg-black/30 border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-white/50">
            <span>Son {recentBars.length} Ses Kalitesi Örneği</span>
            <span>Hedef ≥ 3.80 MOS</span>
          </div>
          <div className="h-14 flex items-end gap-1" aria-label="MOS kalite çubukları">
            {recentBars.map((s) => {
              const pct = Math.max(12, Math.min(100, Math.round(((s.mos - 1) / 3.5) * 100)));
              const colorCls =
                s.mos >= 4.0
                  ? 'bg-emerald-400/80'
                  : s.mos >= 3.3
                    ? 'bg-cyan-400/80'
                    : 'bg-rose-400/85';
              return (
                <div
                  key={s.id}
                  title={`@${s.username} • MOS ${s.mos.toFixed(2)} • ${s.rttMs}ms • %${s.packetLossPct} kayıp (${s.transport.toUpperCase()})`}
                  style={{ height: `${pct}%` }}
                  className={`flex-1 rounded-t ${colorCls} transition-all`}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
