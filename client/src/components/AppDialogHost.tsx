import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppConfirmOptions,
  AppPromptOptions,
  AppToastAction,
  AppToastVariant,
  registerAppDialogHandlers,
} from '../utils/appDialogs';

interface ToastEntry {
  id: string;
  message: string;
  variant: AppToastVariant;
  action?: AppToastAction;
  durationMs: number;
}

type PendingModal =
  | {
      kind: 'confirm';
      options: AppConfirmOptions;
      resolve: (value: boolean) => void;
    }
  | {
      kind: 'prompt';
      options: AppPromptOptions;
      resolve: (value: string | null) => void;
    };

const ToastItem: React.FC<{
  toast: ToastEntry;
  onDismiss: (id: string) => void;
}> = ({ toast, onDismiss }) => {
  const [paused, setPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(toast.durationMs);
  const [dragX, setDragX] = useState(0);
  const startXRef = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    const stepMs = 80;
    const id = window.setInterval(() => {
      setRemainingMs((prev) => {
        const next = prev - stepMs;
        if (next <= 0) {
          window.clearInterval(id);
          onDismiss(toast.id);
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [paused, toast.id, onDismiss]);

  const styles =
    toast.variant === 'error'
      ? 'border-rose-400/50 bg-[#231218]/95 text-rose-100'
      : toast.variant === 'warning'
      ? 'border-amber-400/50 bg-[#221c10]/95 text-amber-100'
      : toast.variant === 'success'
      ? 'border-emerald-400/50 bg-[#0f221b]/95 text-emerald-100'
      : 'border-sky-400/45 bg-[#111622]/95 text-slate-100';
  const progressBg =
    toast.variant === 'error'
      ? 'bg-rose-400'
      : toast.variant === 'warning'
      ? 'bg-amber-400'
      : toast.variant === 'success'
      ? 'bg-emerald-400'
      : 'bg-sky-400';
  const Icon =
    toast.variant === 'error'
      ? XCircle
      : toast.variant === 'warning'
      ? AlertTriangle
      : toast.variant === 'success'
      ? CheckCircle2
      : Info;
  const pct = Math.max(0, Math.min(100, (remainingMs / toast.durationMs) * 100));

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onPointerDown={(e) => {
        startXRef.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (startXRef.current === null) return;
        const delta = Math.max(0, e.clientX - startXRef.current);
        setDragX(delta);
      }}
      onPointerUp={() => {
        if (startXRef.current === null) return;
        const dismiss = dragX > 72;
        startXRef.current = null;
        setDragX(0);
        if (dismiss) onDismiss(toast.id);
      }}
      onPointerCancel={() => {
        startXRef.current = null;
        setDragX(0);
      }}
      style={{
        transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
        opacity: dragX > 0 ? Math.max(0.25, 1 - dragX / 160) : 1,
      }}
      className={`pointer-events-auto relative overflow-hidden rounded-2xl border px-3.5 py-2.5 shadow-2xl backdrop-blur-xl flex items-start gap-2.5 text-xs animate-fade-in touch-pan-y ${styles}`}
    >
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 space-y-1.5">
        <span className="block whitespace-pre-line leading-relaxed">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onDismiss(toast.id);
            }}
            className="inline-flex items-center px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white transition"
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Bildirimi kapat"
        className="p-0.5 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100 shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
        <div
          style={{ width: `${pct}%` }}
          className={`h-full transition-[width] duration-75 ${progressBg}`}
        />
      </div>
    </div>
  );
};

export const AppDialogHost: React.FC = () => {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [modal, setModal] = useState<PendingModal | null>(null);
  const [promptValue, setPromptValue] = useState('');
  const promptInputRef = useRef<HTMLInputElement | null>(null);
  const queueRef = useRef<PendingModal[]>([]);
  const modalRef = useRef<PendingModal | null>(null);

  useEffect(() => {
    modalRef.current = modal;
    if (modal?.kind === 'prompt') {
      setPromptValue(modal.options.defaultValue || '');
      window.setTimeout(() => {
        promptInputRef.current?.focus();
        promptInputRef.current?.select();
      }, 30);
    }
  }, [modal]);

  useEffect(() => {
    const showNextOrClear = () => {
      const next = queueRef.current.shift() || null;
      setModal(next);
    };

    return registerAppDialogHandlers({
      toast: (message, variant, options) => {
        const id = `apptoast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const durationMs = Math.max(1500, Math.min(12000, options?.durationMs ?? 4600));
        setToasts((prev) => [
          ...prev.slice(-4),
          { id, message, variant, action: options?.action, durationMs },
        ]);
      },
      confirm: (options) =>
        new Promise<boolean>((resolve) => {
          const item: PendingModal = {
            kind: 'confirm',
            options,
            resolve: (val) => {
              resolve(val);
              showNextOrClear();
            },
          };
          if (modalRef.current) {
            queueRef.current.push(item);
          } else {
            setModal(item);
          }
        }),
      prompt: (options) =>
        new Promise<string | null>((resolve) => {
          const item: PendingModal = {
            kind: 'prompt',
            options,
            resolve: (val) => {
              resolve(val);
              showNextOrClear();
            },
          };
          if (modalRef.current) {
            queueRef.current.push(item);
          } else {
            setModal(item);
          }
        }),
    });
  }, []);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (modal.kind === 'confirm') modal.resolve(false);
        else modal.resolve(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const toastNode =
    toasts.length > 0 ? (
      <div className="fixed top-12 right-5 z-[10010] space-y-2 max-w-sm w-full pointer-events-none select-none">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    ) : null;

  const modalNode = modal ? (
    <div
      className="fixed inset-0 z-[10020] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={() => {
        if (modal.kind === 'confirm') modal.resolve(false);
        else modal.resolve(null);
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121622] p-5 shadow-[0_25px_70px_rgba(0,0,0,0.8)] space-y-4 text-white"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-bold text-white">
            {modal.options.title || (modal.kind === 'confirm' ? 'Onay Gerekli' : 'Bilgi Girin')}
          </h3>
          <button
            type="button"
            onClick={() => {
              if (modal.kind === 'confirm') modal.resolve(false);
              else modal.resolve(null);
            }}
            className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-white/80 whitespace-pre-line leading-relaxed">
          {modal.options.message}
        </p>

        {modal.kind === 'confirm' ? (
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => modal.resolve(false)}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/85 transition"
            >
              {modal.options.cancelLabel || 'İptal'}
            </button>
            <button
              type="button"
              onClick={() => modal.resolve(true)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                modal.options.danger
                  ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-lg shadow-rose-500/25'
                  : 'bg-sky-500 hover:bg-sky-400 text-black shadow-lg shadow-sky-500/20'
              }`}
            >
              {modal.options.confirmLabel || 'Onayla'}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              modal.resolve(promptValue);
            }}
            className="space-y-3"
          >
            <input
              ref={promptInputRef}
              type="text"
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              placeholder={modal.options.placeholder || ''}
              className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-white/35 outline-none focus:border-sky-400/60"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => modal.resolve(null)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/85 transition"
              >
                {modal.options.cancelLabel || 'İptal'}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold transition"
              >
                {modal.options.confirmLabel || 'Tamam'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  ) : null;

  if (typeof document === 'undefined') return null;
  return createPortal(
    <>
      {toastNode}
      {modalNode}
    </>,
    document.body
  );
};
