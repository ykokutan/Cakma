import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Send, Trash2, Webhook } from 'lucide-react';
import { authFetch, getStoredServerHost } from '../../utils/authFetch';

interface DlqItem {
  id: string;
  source: string;
  url: string;
  attempts: number;
  lastError: string;
  lastStatus?: number;
  lastAttemptAt: string;
}

export const AdminWebhookDlqCard: React.FC = () => {
  const [items, setItems] = useState<DlqItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadDlq = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(getStoredServerHost(), '/api/admin/webhooks/dlq');
      const data = await res.json();
      if (res.ok && data?.ok) {
        setItems(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // ignore load failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDlq();
  }, [loadDlq]);

  const handleRetry = async (id: string) => {
    setBusyId(id);
    setStatusMsg(null);
    try {
      const res = await authFetch(getStoredServerHost(), `/api/admin/webhooks/dlq/${encodeURIComponent(id)}/retry`, {
        method: 'POST',
      });
      const data = await res.json();
      if (Array.isArray(data?.items)) {
        setItems(data.items);
      }
      setStatusMsg(data?.delivered ? 'Webhook başarıyla yeniden iletildi.' : `Tekrar deneme başarısız: ${data?.error || 'Hata'}`);
    } catch {
      setStatusMsg('Tekrar deneme sırasında ağ hatası oluştu.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await authFetch(getStoredServerHost(), `/api/admin/webhooks/dlq/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.items)) {
        setItems(data.items);
      }
    } catch {}
    setBusyId(null);
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Webhook className="w-4 h-4 text-amber-400" />
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Webhook Ölü Mektup Kuyruğu (DLQ) ({items.length})
            </h4>
            <p className="text-[11px] text-white/45">
              Üstel geri çekilmeyle 3 denemede teslim edilemeyen webhook çağrıları burada saklanır.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDlq()}
          disabled={loading}
          className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-white/80 flex items-center gap-1"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Yenile
        </button>
      </div>

      {statusMsg && (
        <div className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-amber-200">
          {statusMsg}
        </div>
      )}

      {items.length === 0 ? (
        <div className="text-[11px] text-white/40 py-2">Bekleyen başarısız webhook teslimatı bulunmuyor.</div>
      ) : (
        <div className="space-y-2 max-h-52 overflow-y-auto">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                    {item.source}
                  </span>
                  <span className="text-white/50">{item.attempts} deneme</span>
                  {item.lastStatus && <span className="text-rose-300">HTTP {item.lastStatus}</span>}
                </div>
                <div className="text-[11px] text-white/75 truncate mt-0.5">{item.url}</div>
                <div className="text-[10px] text-rose-300/80 truncate">{item.lastError}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void handleRetry(item.id)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/30 text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"
                >
                  <Send className="w-3 h-3" />
                  Tekrar Gönder
                </button>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void handleDelete(item.id)}
                  className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/20 disabled:opacity-40"
                  title="Kuyruktan Sil"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
