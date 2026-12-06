import React, { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw, RotateCcw } from 'lucide-react';
import { authFetch } from '../../../utils/authFetch';
import type { RequestAdminDialogFn, SystemConfigRevisionSummary } from '../adminTypes';
import { WorkspaceCard, WorkspaceStatusBadge } from '../../ui/WorkspaceShell';

interface SystemRevisionsSectionProps {
  currentServerHost: string;
  canRollback: boolean;
  onAfterRollback: () => void;
  onRequestDialog: RequestAdminDialogFn;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const SystemRevisionsSection: React.FC<SystemRevisionsSectionProps> = ({
  currentServerHost,
  canRollback,
  onAfterRollback,
  onRequestDialog,
  onNotify,
}) => {
  const [revisions, setRevisions] = useState<SystemConfigRevisionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRevisions = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch(currentServerHost, '/api/admin/config-revisions');
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && Array.isArray(data.revisions)) {
        setRevisions(data.revisions as SystemConfigRevisionSummary[]);
      }
    } catch {
      // ignore network error
    } finally {
      setLoading(false);
    }
  }, [currentServerHost]);

  useEffect(() => {
    void loadRevisions();
  }, [loadRevisions]);

  const executeRollback = async (revId: string) => {
    setBusyId(revId);
    try {
      const resp = await authFetch(
        currentServerHost,
        `/api/admin/config-revisions/${encodeURIComponent(revId)}/rollback`,
        { method: 'POST' }
      );
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok) {
        if (Array.isArray(data.revisions)) {
          setRevisions(data.revisions as SystemConfigRevisionSummary[]);
        } else {
          await loadRevisions();
        }
        onNotify('success', `Sistem yapılandırması "${revId}" revizyonuna geri alındı.`);
        onAfterRollback();
      } else {
        onNotify('error', data?.error || 'Revizyona geri dönülemedi.');
      }
    } catch {
      onNotify('error', 'Sunucuya ulaşılamadı.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <WorkspaceCard
      title="Sistem Yapılandırma Revizyon Geçmişi & Geri Alma"
      subtitle="Her sistem yapılandırma kaydının anlık fark özeti son 15 değişiklik boyunca saklanır; gizli alanlar maskelenir."
      icon={<History className="w-4 h-4 text-amber-300" />}
      headerRight={
        <button
          type="button"
          onClick={() => void loadRevisions()}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/80 flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Yenile</span>
        </button>
      }
    >
      {revisions.length === 0 ? (
        <div className="py-8 text-center text-xs text-white/45">
          Henüz kaydedilmiş sistem yapılandırma revizyonu bulunmuyor. Sistem ayarlarında bir değişiklik yaptığınızda burada görünecektir.
        </div>
      ) : (
        <div className="space-y-3">
          {revisions.map((rev, idx) => (
            <div
              key={rev.id}
              className="rounded-xl bg-black/35 border border-white/[0.08] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {idx === 0 && <WorkspaceStatusBadge text="Son Revizyon" tone="emerald" />}
                  <span className="font-mono text-[11px] font-bold text-amber-300">{rev.id}</span>
                  <span className="text-xs font-semibold text-white truncate">{rev.summary}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-white/50">
                    @{rev.author} · {new Date(rev.createdAt).toLocaleString('tr-TR')}
                  </span>
                  {canRollback && idx > 0 && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() =>
                        onRequestDialog({
                          type: 'confirm',
                          title: 'Yapılandırmayı Geri Al',
                          description: `"${rev.id}" revizyonundaki ayarları aktif sunucu yapılandırması olarak geri yüklemek istiyor musunuz?`,
                          confirmLabel: 'Bu Revizyona Geri Dön',
                          tone: 'amber',
                          onConfirm: () => {
                            void executeRollback(rev.id);
                          },
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-[11px] font-bold text-amber-200 flex items-center gap-1 transition disabled:opacity-40"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{busyId === rev.id ? 'Geri Alınıyor...' : 'Bu Revizyona Geri Dön'}</span>
                    </button>
                  )}
                </div>
              </div>

              {rev.changes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {rev.changes.slice(0, 8).map((chg) => (
                    <span
                      key={`${rev.id}-${chg.key}`}
                      className="px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[10px] font-mono text-white/80"
                    >
                      <span className="text-amber-200">{chg.key}:</span>{' '}
                      <span className="text-rose-300/80 line-through">{chg.before}</span> →{' '}
                      <span className="text-emerald-300">{chg.after}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </WorkspaceCard>
  );
};
