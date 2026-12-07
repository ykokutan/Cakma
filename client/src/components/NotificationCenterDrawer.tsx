import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Info,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  clearToastHistory,
  getToastHistory,
  markAllToastsRead,
  subscribeToastHistory,
  type ToastHistoryItem,
} from '../utils/appDialogs';
import { EmptyState } from './ui/EmptyState';
import { SegmentedControl } from './ui/SegmentedControl';
import { useAuth } from '../context/AuthContext';
import { t } from '../utils/i18n';

interface NotificationCenterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationCenterDrawer: React.FC<NotificationCenterDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const { language } = useAuth();
  const [items, setItems] = useState<ToastHistoryItem[]>(() => getToastHistory());
  const [filter, setFilter] = useState<'all' | 'success' | 'alerts'>('all');

  useEffect(() => {
    setItems(getToastHistory());
    return subscribeToastHistory((next) => setItems(next));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    markAllToastsRead();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filtered = items.filter((item) => {
    if (filter === 'success') return item.variant === 'success';
    if (filter === 'alerts') return item.variant === 'warning' || item.variant === 'error';
    return true;
  });

  const node = (
    <div
      className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-sm flex justify-end animate-fade-in"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t(language, 'notifHistoryTitle')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm h-full spatial-modal-shell border-l border-white/15 flex flex-col shadow-2xl animate-spring-in"
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl ui-accent-soft border flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">{t(language, 'notifHistoryTitle')}</h3>
              <p className="text-[11px] text-white/45">{t(language, 'notifHistorySubtitle')}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearToastHistory}
                className="px-2 py-1 rounded-lg hover:bg-rose-500/15 text-[11px] font-semibold text-white/60 hover:text-rose-300 flex items-center gap-1 transition"
                title={t(language, 'notifHistoryTitle')}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t(language, 'clearBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t(language, 'close')}
              className="w-8 h-8 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-white/[0.06] shrink-0">
          <SegmentedControl<'all' | 'success' | 'alerts'>
            ariaLabel={t(language, 'notifHistoryTitle')}
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: `${t(language, 'notifFilterAll')} (${items.length})` },
              { id: 'success', label: t(language, 'notifFilterSuccess') },
              { id: 'alerts', label: t(language, 'notifFilterAlerts') },
            ]}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filtered.length === 0 ? (
            <EmptyState
              compact
              icon={<Bell className="w-5 h-5 text-white/60" />}
              title="Henüz bildirim yok"
              description="Oturum boyunca oluşan bilgi, başarı ve uyarı bildirimleri burada toplanır."
            />
          ) : (
            filtered.map((item) => {
              const Icon =
                item.variant === 'error'
                  ? XCircle
                  : item.variant === 'warning'
                  ? AlertTriangle
                  : item.variant === 'success'
                  ? CheckCircle2
                  : Info;
              const iconColor =
                item.variant === 'error'
                  ? 'text-rose-400'
                  : item.variant === 'warning'
                  ? 'text-amber-300'
                  : item.variant === 'success'
                  ? 'text-emerald-400'
                  : 'text-sky-400';
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl ui-surface-card border flex items-start gap-2.5 text-xs"
                >
                  <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-white/90 whitespace-pre-line leading-relaxed break-words">
                      {item.message}
                    </p>
                    <span className="block mt-1 text-[10px] text-white/40 font-mono">
                      {new Date(item.createdAt).toLocaleTimeString('tr-TR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};
