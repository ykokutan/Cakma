import React, { useEffect, useRef, useState } from 'react';
import { History, X } from 'lucide-react';
import { decryptDmMessage, isE2eeCiphertext } from '../../utils/e2ee';
import {
  decryptGroupDmMessage,
  getCachedGroupSenderKey,
  isGroupE2eeCiphertext,
} from '../../utils/groupE2ee';

interface EditHistoryEntry {
  content: string;
  editedAt: string;
}

interface EditHistoryPopoverProps {
  editHistory?: EditHistoryEntry[];
  currentUsername?: string;
  dmPeerPublicKey?: string;
  groupDmId?: string;
  groupDmEpoch?: number;
  triggerClassName?: string;
}

export const EditHistoryPopover: React.FC<EditHistoryPopoverProps> = ({
  editHistory,
  currentUsername,
  dmPeerPublicKey,
  groupDmId,
  groupDmEpoch = 1,
  triggerClassName = 'ml-1 italic text-white/40',
}) => {
  const [open, setOpen] = useState(false);
  const [decryptedMap, setDecryptedMap] = useState<Record<number, string>>({});
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || !editHistory || editHistory.length === 0) return;
    let cancelled = false;

    const runDecrypt = async () => {
      const next: Record<number, string> = {};
      for (let i = 0; i < editHistory.length; i++) {
        const raw = editHistory[i].content;
        if (isE2eeCiphertext(raw) && currentUsername && dmPeerPublicKey) {
          const plain = await decryptDmMessage(raw, currentUsername, dmPeerPublicKey);
          if (plain) next[i] = plain;
        } else if (isGroupE2eeCiphertext(raw) && groupDmId) {
          const key = getCachedGroupSenderKey(groupDmId, groupDmEpoch);
          if (key) {
            const plain = await decryptGroupDmMessage(raw, key);
            if (plain) next[i] = plain;
          }
        }
      }
      if (!cancelled && Object.keys(next).length > 0) {
        setDecryptedMap(next);
      }
    };

    void runDecrypt();
    return () => {
      cancelled = true;
    };
  }, [open, editHistory, currentUsername, dmPeerPublicKey, groupDmId, groupDmEpoch]);

  if (!editHistory || editHistory.length === 0) {
    return <span className={triggerClassName}>(düzenlendi)</span>;
  }

  return (
    <span ref={rootRef} className="relative inline-block">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`${triggerClassName} hover:text-cyan-300 underline decoration-dotted cursor-pointer transition`}
        title={`Düzenleme geçmişini görüntüle (${editHistory.length} eski sürüm)`}
      >
        (düzenlendi)
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 top-5 z-50 w-72 max-w-[82vw] rounded-2xl border border-white/15 bg-[#121622]/98 backdrop-blur-2xl p-3 shadow-2xl text-left not-italic space-y-2"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
            <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-cyan-400" />
              <span>Düzenleme Geçmişi (Son {editHistory.length})</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-white/45 hover:text-white p-0.5 rounded-md hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="max-h-48 overflow-y-auto space-y-2 pr-0.5">
            {editHistory
              .map((entry, idx) => ({ entry, idx }))
              .reverse()
              .map(({ entry, idx }) => {
                const isEncrypted =
                  isE2eeCiphertext(entry.content) || isGroupE2eeCiphertext(entry.content);
                const text = decryptedMap[idx] ?? (isEncrypted ? '🔒 Şifreli eski sürüm' : entry.content);
                const timeLabel = (() => {
                  const ms = Date.parse(entry.editedAt);
                  return Number.isFinite(ms)
                    ? new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : '';
                })();
                return (
                  <div
                    key={`${idx}-${entry.editedAt}`}
                    className="rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-2 space-y-0.5"
                  >
                    <div className="text-[10px] text-white/40 font-mono">
                      Sürüm #{idx + 1} {timeLabel ? `• ${timeLabel}` : ''}
                    </div>
                    <div className="text-xs text-white/85 whitespace-pre-wrap break-words">
                      {text}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </span>
  );
};
