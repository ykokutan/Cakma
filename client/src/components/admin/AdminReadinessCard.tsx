import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { authFetch } from '../../utils/authFetch';
import type { SystemReadinessReport } from './adminTypes';
import { WorkspaceCard, WorkspaceStatusBadge } from '../ui/WorkspaceShell';

interface AdminReadinessCardProps {
  currentServerHost: string;
  onGoToSection: (section: 'general' | 'security' | 'email' | 'media' | 'backup') => void;
}

export const AdminReadinessCard: React.FC<AdminReadinessCardProps> = ({
  currentServerHost,
  onGoToSection,
}) => {
  const [report, setReport] = useState<SystemReadinessReport | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReadiness = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch(currentServerHost, '/api/admin/readiness');
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && data.report) {
        setReport(data.report as SystemReadinessReport);
      }
    } catch {
      // ignore network glitches
    } finally {
      setLoading(false);
    }
  }, [currentServerHost]);

  useEffect(() => {
    void loadReadiness();
  }, [loadReadiness]);

  const tone: 'emerald' | 'amber' | 'rose' =
    report?.status === 'healthy' ? 'emerald' : report?.status === 'critical' ? 'rose' : 'amber';

  return (
    <WorkspaceCard
      title="Hazır Bulunuşluk & Sistem Sağlığı Kontrol Listesi"
      subtitle={
        report
          ? `Son tarama: ${new Date(report.checkedAt).toLocaleTimeString('tr-TR')}`
          : 'Altyapı ve güvenlik kontrolleri yükleniyor...'
      }
      icon={<ShieldCheck className="w-4 h-4 text-emerald-300" />}
      tone={report?.status === 'critical' ? 'rose' : 'default'}
      headerRight={
        <div className="flex items-center gap-2">
          {report && (
            <WorkspaceStatusBadge
              text={`Skor: ${report.score}/100`}
              tone={tone}
            />
          )}
          <button
            type="button"
            onClick={() => void loadReadiness()}
            disabled={loading}
            className="px-2.5 py-1 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-white/80 flex items-center gap-1 transition"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Tara</span>
          </button>
        </div>
      }
    >
      {!report ? (
        <div className="py-4 text-xs text-white/45">Sağlık kontrolleri alınıyor...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {report.checks.map((chk) => (
            <div
              key={chk.id}
              className="rounded-xl bg-black/30 border border-white/[0.07] p-3 flex items-start justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {chk.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : chk.status === 'fail' ? (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{chk.label}</div>
                  <div className="text-[11px] text-white/55 leading-relaxed mt-0.5">{chk.detail}</div>
                </div>
              </div>
              {chk.status !== 'pass' && (
                <button
                  type="button"
                  onClick={() => onGoToSection(chk.targetSection)}
                  className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-[10px] font-bold text-amber-200 shrink-0 transition"
                >
                  Ayara Git
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
};
