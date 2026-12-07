import React, { memo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { MessageActionButton } from '../../types';
import { authFetch, getStoredServerHost } from '../../utils/authFetch';
import { appToast } from '../../utils/appDialogs';

interface ChatInteractiveButtonsProps {
  channelId: string;
  messageId: string;
  components?: MessageActionButton[];
}

const STYLE_CLASS_MAP: Record<NonNullable<MessageActionButton['style']>, string> = {
  primary: 'bg-sky-500/20 hover:bg-sky-500/35 border-sky-400/40 text-sky-100',
  secondary: 'bg-white/10 hover:bg-white/20 border-white/15 text-white/85',
  success: 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/40 text-emerald-100',
  danger: 'bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/40 text-rose-100',
};

export const ChatInteractiveButtons: React.FC<ChatInteractiveButtonsProps> = memo(
  ({ channelId, messageId, components }) => {
    const [busyId, setBusyId] = useState<string | null>(null);
    const [ackedId, setAckedId] = useState<string | null>(null);

    if (!Array.isArray(components) || components.length === 0) return null;

    const handleClick = async (btn: MessageActionButton) => {
      if (busyId) return;
      setBusyId(btn.customId);
      try {
        const res = await authFetch(getStoredServerHost(), '/api/bots/interactions/click', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channelId,
            messageId,
            customId: btn.customId,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.ok) {
          setAckedId(btn.customId);
          appToast(`${btn.label} etkileşimi bota iletildi.`, 'success');
        } else {
          appToast(data?.error || 'Bot etkileşimi gönderilemedi.', 'error');
        }
      } catch {
        appToast('Bot etkileşimi sırasında bağlantı hatası oluştu.', 'error');
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        {components.slice(0, 5).map((btn) => {
          const styleCls = STYLE_CLASS_MAP[btn.style || 'primary'] || STYLE_CLASS_MAP.primary;
          const isBusy = busyId === btn.customId;
          const isAcked = ackedId === btn.customId;
          return (
            <button
              key={btn.customId}
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void handleClick(btn)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50 ${styleCls} ${
                isAcked ? 'ring-1 ring-white/40' : ''
              }`}
            >
              {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>
    );
  }
);

ChatInteractiveButtons.displayName = 'ChatInteractiveButtons';
