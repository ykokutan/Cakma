import React, { useMemo, useState } from 'react';
import { Share2, Send, X, FileText, Hash, MessageCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useSocial } from '../../context/SocialContext';
import { uploadDataUrlAttachment } from '../../utils/uploadAttachment';
import { authFetch } from '../../utils/authFetch';
import { appToast } from '../../utils/appDialogs';
import type { AndroidSharedPayload } from '../../utils/mobileVoiceBridge';

interface ShareTargetPickerModalProps {
  payload: AndroidSharedPayload | null;
  onClose: () => void;
}

export const ShareTargetPickerModal: React.FC<ShareTargetPickerModalProps> = ({
  payload,
  onClose,
}) => {
  const { currentUser, currentServerHost } = useAuth();
  const { servers, groupDms, selectServer, selectChannel } = useChat();
  const { friends } = useSocial();
  const [note, setNote] = useState(payload?.text || '');
  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [sending, setSending] = useState(false);

  const targets = useMemo(() => {
    const list: Array<{
      key: string;
      channelId: string;
      serverId: string;
      targetType: 'channel' | 'dm' | 'group_dm';
      label: string;
    }> = [];

    for (const srv of servers || []) {
      if (srv.id === 'direct-messages') continue;
      for (const ch of srv.channels || []) {
        if (ch.type === 'text' || ch.type === 'announcement') {
          list.push({
            key: `ch:${srv.id}:${ch.id}`,
            channelId: ch.id,
            serverId: srv.id,
            targetType: 'channel',
            label: `${srv.name} / #${ch.name}`,
          });
        }
      }
    }

    for (const gdm of groupDms || []) {
      if (gdm.e2eeEnabled) continue;
      list.push({
        key: `gdm:${gdm.id}`,
        channelId: gdm.id,
        serverId: 'direct-messages',
        targetType: 'group_dm',
        label: `Grup DM: ${gdm.name}`,
      });
    }

    const me = currentUser?.username?.toLowerCase() || '';
    for (const friend of friends || []) {
      const f = String(friend?.username || '').trim();
      if (!f || !me || friend?.e2eePublicKey) continue;
      const pair = [me, f.toLowerCase()].sort();
      list.push({
        key: `dm:${f}`,
        channelId: `dm-${pair[0]}-${pair[1]}`,
        serverId: 'direct-messages',
        targetType: 'dm',
        label: `DM: @${f}`,
      });
    }

    return list;
  }, [servers, friends, groupDms, currentUser?.username]);

  const activeChoice = targets.find((t) => t.key === selectedTarget) || targets[0] || null;

  if (!payload) return null;

  const handleSend = async () => {
    if (!activeChoice) {
      appToast('Paylaşım yapılacak kanal veya sohbet seçin.', 'warning');
      return;
    }
    if (payload.error) {
      appToast(payload.error, 'error');
      return;
    }
    setSending(true);
    try {
      let textToSend = note.trim();
      if (payload.dataUrl && payload.fileName) {
        const uploaded = await uploadDataUrlAttachment(
          currentServerHost,
          {
            name: payload.fileName,
            type: payload.mimeType || 'application/octet-stream',
            dataUrl: payload.dataUrl,
          },
          8
        );
        textToSend = textToSend ? `${textToSend}\n${uploaded.url}` : uploaded.url;
      }
      if (!textToSend) {
        appToast('Paylaşılacak metin veya dosya boş.', 'warning');
        setSending(false);
        return;
      }

      const res = await authFetch(currentServerHost, '/api/chat/quick-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: activeChoice.targetType,
          targetId: activeChoice.channelId,
          channelId: activeChoice.channelId,
          serverId: activeChoice.serverId,
          content: textToSend,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Paylaşım gönderilemedi.');
      }

      if (activeChoice.targetType === 'channel') {
        selectServer(activeChoice.serverId);
        selectChannel(activeChoice.channelId);
      }
      appToast(`${activeChoice.label} hedefine paylaşıldı!`, 'success');
      onClose();
    } catch (err: unknown) {
      appToast(err instanceof Error ? err.message : 'Paylaşım başarısız oldu.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121520] p-5 text-white shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Çakma ile Paylaş</h3>
              <p className="text-[11px] text-white/55">Hedef kanal veya sohbeti seçin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-white/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {payload.error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
            {payload.error}
          </div>
        )}

        {payload.fileName && (
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs">
            <FileText className="w-4 h-4 text-sky-300 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-white">{payload.fileName}</div>
              <div className="text-[10px] text-white/50">
                {payload.mimeType || 'dosya'}{' '}
                {payload.fileSize ? `• ${Math.round(payload.fileSize / 1024)} KB` : ''}
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-white/70 flex items-center gap-1.5">
            {activeChoice?.targetType === 'channel' ? (
              <Hash className="w-3.5 h-3.5 text-cyan-300" />
            ) : (
              <MessageCircle className="w-3.5 h-3.5 text-emerald-300" />
            )}
            <span>Hedef Kanal / Sohbet</span>
          </label>
          <select
            value={activeChoice?.key || ''}
            onChange={(e) => setSelectedTarget(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white outline-none focus:border-sky-400"
          >
            {targets.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-white/70">Mesaj / Not</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Eklemek istediğiniz mesaj..."
            className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white outline-none focus:border-sky-400 resize-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white/80"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={sending || !activeChoice || Boolean(payload.error)}
            onClick={handleSend}
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Gönderiliyor...' : 'Paylaş'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
