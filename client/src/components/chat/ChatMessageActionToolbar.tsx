import React from 'react';
import {
  Bookmark,
  Check,
  Clock,
  Copy,
  CornerUpLeft,
  Edit2,
  Flag,
  Forward,
  Languages,
  MessageSquare,
  MoreHorizontal,
  Pin,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { t } from '../../utils/i18n';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { isE2eeCiphertext } from '../../utils/e2ee';
import { isGroupE2eeCiphertext } from '../../utils/groupE2ee';
import { appToast } from '../../utils/appDialogs';
import type { Message } from '../../types';

export interface ChatMessageActionToolbarProps {
  msg: Message;
  isMe: boolean;
  isDirectSpace: boolean;
  activeChannelId: string;
  quickReactions: string[];
  isActionOpen: boolean;
  isMobileViewport: boolean;
  copiedMsgId: string | null;
  translateTargetLang: 'tr' | 'en' | 'de' | 'ru';
  setOpenActionMsgId: React.Dispatch<React.SetStateAction<string | null>>;
  onReactWithLru: (msgId: string, emoji: string) => void;
  onSetReplyingTo: (r: { id: string; username: string; content: string } | null) => void;
  onSetActiveThreadMsgId: (id: string | null) => void;
  onSetForwardingMessage: (m: Message | null) => void;
  onCopyMessage: (msgId: string, content: string) => void;
  onTranslateMessage: (msgId: string, rawText: string, overrideLang?: 'tr' | 'en' | 'de' | 'ru') => Promise<void>;
  onSetEditingMsgId: (id: string | null) => void;
  onSetEditingText: (text: string) => void;
  onSetReportTarget: (
    v: {
      targetUsername: string;
      serverId?: string;
      channelId?: string;
      messageId?: string;
      messagePreview?: string;
    } | null
  ) => void;
}

export const ChatMessageActionToolbar: React.FC<ChatMessageActionToolbarProps> = ({
  msg,
  isMe,
  isDirectSpace,
  activeChannelId,
  quickReactions,
  isActionOpen,
  isMobileViewport,
  copiedMsgId,
  translateTargetLang,
  setOpenActionMsgId,
  onReactWithLru,
  onSetReplyingTo,
  onSetActiveThreadMsgId,
  onSetForwardingMessage,
  onCopyMessage,
  onTranslateMessage,
  onSetEditingMsgId,
  onSetEditingText,
  onSetReportTarget,
}) => {
  const { currentUser, language } = useAuth();
  const { activeServer, togglePinMessage, deleteMessage } = useChat();
  const { bookmarkedMessages, toggleBookmarkMessage, addReminder } = useWorkspace();

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute -top-3.5 right-2 ${
        isActionOpen
          ? 'opacity-100 pointer-events-auto z-30'
          : 'opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto group-focus-within/msg:opacity-100 group-focus-within/msg:pointer-events-auto z-20'
      } transition-all flex items-center gap-0.5 spatial-popover rounded-full px-1.5 py-0.5 shadow-xl select-none`}
    >
      {quickReactions.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onReactWithLru(msg.id, emoji)}
          className="text-xs hover:scale-125 transition-transform px-1 py-0.5"
          title={`${emoji} tepkisi ver`}
          aria-label={`${emoji} tepkisi ver`}
        >
          {emoji}
        </button>
      ))}
      <div className="w-[1px] h-3 bg-white/20 mx-0.5" />
      <button
        type="button"
        onClick={() => onSetReplyingTo({ id: msg.id, username: msg.author.username, content: msg.content || 'Ek / Medya' })}
        title="Yanıtla"
        aria-label="Mesajı yanıtla"
        className="p-1 rounded-full text-xs text-slate-400 hover:text-blue-400 transition-colors"
      >
        <CornerUpLeft className="w-3 h-3" />
      </button>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenActionMsgId((prev) => (prev === msg.id ? null : msg.id))}
          title={t(language, 'moreActions')}
          aria-label={t(language, 'moreActions')}
          className={`p-1 rounded-full text-xs transition-colors ${
            isActionOpen ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
        {isActionOpen && !isMobileViewport && (
          <div className="absolute right-0 top-7 z-40 w-44 rounded-2xl ios-glass border border-white/15 shadow-2xl p-1.5 text-xs text-white animate-fade-in">
            <div className="flex items-center justify-around pb-1 mb-1 border-b border-white/10">
              {['😂', '🎉', '💀', '👀'].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    onReactWithLru(msg.id, em);
                    setOpenActionMsgId(null);
                  }}
                  className="p-1 rounded-lg hover:bg-white/10 text-sm transition hover:scale-110"
                  aria-label={`${em} tepkisi ver`}
                >
                  {em}
                </button>
              ))}
            </div>
            {!isDirectSpace && (
              <button
                type="button"
                onClick={() => {
                  onSetActiveThreadMsgId(msg.id);
                  setOpenActionMsgId(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left text-cyan-300"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Alt Konu Aç</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onSetForwardingMessage(msg);
                setOpenActionMsgId(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left text-indigo-300"
            >
              <Forward className="w-3.5 h-3.5" />
              <span>{t(language, 'forwardMessage')}</span>
            </button>
            {msg.content && !isE2eeCiphertext(msg.content) && !isGroupE2eeCiphertext(msg.content) && (
              <button
                type="button"
                onClick={() => {
                  const activeCh = activeServer?.channels.find((c) => c.id === activeChannelId);
                  window.dispatchEvent(
                    new CustomEvent('cakma-share-to-social', {
                      detail: {
                        serverName: activeServer?.id === 'direct-messages' ? undefined : activeServer?.name,
                        channelName: activeCh?.name,
                        originalAuthor: msg.author.username,
                        excerpt: msg.content.slice(0, 600),
                      },
                    })
                  );
                  setOpenActionMsgId(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left text-rose-200"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{t(language, 'socialShareFromChat')}</span>
              </button>
            )}
            {msg.content && (
              <button
                type="button"
                onClick={() => {
                  onCopyMessage(msg.id, msg.content);
                  setOpenActionMsgId(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left"
              >
                {copiedMsgId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Mesajı Kopyala</span>
              </button>
            )}
            {msg.content &&
              !isE2eeCiphertext(msg.content) &&
              !isGroupE2eeCiphertext(msg.content) && (
                <button
                  type="button"
                  onClick={() => {
                    void onTranslateMessage(msg.id, msg.content);
                    setOpenActionMsgId(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left text-sky-300"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>Çevir ({translateTargetLang.toUpperCase()})</span>
                </button>
              )}
            <button
              type="button"
              onClick={() => {
                togglePinMessage(msg.id);
                setOpenActionMsgId(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left"
            >
              <Pin className={`w-3.5 h-3.5 ${msg.isPinned ? 'text-amber-400' : ''}`} />
              <span>{msg.isPinned ? 'Sabitlemeyi Kaldır' : 'Mesajı Sabitle'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                toggleBookmarkMessage(msg);
                setOpenActionMsgId(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left"
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${
                  bookmarkedMessages.some((b) => b.id === msg.id) ? 'text-cyan-400' : ''
                }`}
              />
              <span>
                {bookmarkedMessages.some((b) => b.id === msg.id) ? 'Yer İminden Kaldır' : 'Yer İmlerine Ekle'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                const snippet = (msg.content || msg.transcript || 'Mesaj').replace(/\s+/g, ' ').trim().slice(0, 80);
                addReminder(`${msg.author.username}: ${snippet}`, 15 * 60 * 1000);
                appToast('⏰ 15 dakika sonra hatırlatılacak.', 'success');
                setOpenActionMsgId(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left text-sky-200"
            >
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>15 dk Sonra Hatırlat</span>
            </button>
            {isMe && msg.content && (
              <button
                type="button"
                onClick={() => {
                  onSetEditingMsgId(msg.id);
                  onSetEditingText(msg.content);
                  setOpenActionMsgId(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left text-amber-300"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Düzenle</span>
              </button>
            )}
            {!isMe && (
              <button
                type="button"
                onClick={() => {
                  const rawPreview = (msg.content || '').trim();
                  const messagePreview =
                    rawPreview.startsWith('E2EE:') || rawPreview.startsWith('GE2EE:')
                      ? '[Uçtan Uca Şifreli Mesaj]'
                      : rawPreview.slice(0, 140);
                  onSetReportTarget({
                    targetUsername: msg.author.username,
                    serverId: isDirectSpace ? undefined : activeServer?.id,
                    channelId: activeChannelId,
                    messageId: msg.id,
                    ...(messagePreview ? { messagePreview } : {}),
                  });
                  setOpenActionMsgId(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-rose-500/20 text-left text-rose-300"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{t(language, 'reportActionMenuLabel')}</span>
              </button>
            )}
            {(isMe || isUserServerOwner(currentUser, activeServer)) && (
              <button
                type="button"
                onClick={() => {
                  deleteMessage(msg.id);
                  setOpenActionMsgId(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-rose-500/20 text-left text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sil</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
