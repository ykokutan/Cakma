import React from 'react';
import { ArrowDown, CornerUpLeft, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useTypingUsers } from '../../context/PresenceStore';
import { t } from '../../utils/i18n';
import { findEmojiAutocompleteMatches, applyEmojiAutocomplete } from '../../utils/customEmojiHelper';
import { applyBuiltInEmojiAutocomplete, findBuiltInEmojiMatches } from '../../utils/builtInSlashCommands';
import { AvatarView } from '../AvatarView';
import { BottomSheet } from '../ui/BottomSheet';
import { SLASH_COMMANDS } from './MessageTextRenderer';
import { OfflineQueueBanner } from './OfflineQueueBanner';
import { EmojiAndStickerPicker } from './EmojiAndStickerPicker';
import type { Channel, MessageAttachment } from '../../types';

export interface EmojiGroup {
  label: string;
  emojis: string[];
}

export interface ChatComposerPopoversProps {
  canManageChannels: boolean;
  isMobileViewport: boolean;
  showScrollBottom: boolean;
  pendingNewBelow: number;
  setPendingNewBelow: (n: number) => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  replyingTo: { id: string; username: string; content: string } | null;
  setReplyingTo: (r: { id: string; username: string; content: string } | null) => void;
  isEmojiPickerOpen: boolean;
  setIsEmojiPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  emojiGroups: EmojiGroup[];
  mentionCandidates: { id: string; username: string; avatar: string; status: string }[];
  mentionIndex: number;
  setMentionIndex: React.Dispatch<React.SetStateAction<number>>;
  applyMention: (username: string) => void;
  channelCandidates: Channel[];
  channelIndex: number;
  setChannelIndex: React.Dispatch<React.SetStateAction<number>>;
  applyChannel: (channelName: string) => void;
  inputText: string;
  setInputText: React.Dispatch<React.SetStateAction<string>>;
  setPendingAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
}

export const ChatComposerPopovers: React.FC<ChatComposerPopoversProps> = ({
  canManageChannels,
  isMobileViewport,
  showScrollBottom,
  pendingNewBelow,
  setPendingNewBelow,
  messagesEndRef,
  replyingTo,
  setReplyingTo,
  isEmojiPickerOpen,
  setIsEmojiPickerOpen,
  emojiGroups,
  mentionCandidates,
  mentionIndex,
  setMentionIndex,
  applyMention,
  channelCandidates,
  channelIndex,
  setChannelIndex,
  applyChannel,
  inputText,
  setInputText,
  setPendingAttachments,
}) => {
  const { currentUser, currentServerHost, language } = useAuth();
  const { activeServer, activeChannel, sendMessage } = useChat();
  const { addServerSticker, deleteServerSticker } = useWorkspace();
  const activeChannelTypers = useTypingUsers(activeChannel?.id);

  const activeTypers = activeChannelTypers.filter(
    (u) => u !== currentUser?.username && !currentUser?.blockedUsers?.includes(u)
  );
  const emojiCandidates = findEmojiAutocompleteMatches(inputText, activeServer?.customEmojis || [], 8);
  const builtInCandidates = findBuiltInEmojiMatches(inputText, 8);

  return (
    <>
      {activeTypers.length > 0 && (
        <div className="flex items-center gap-2 px-4 pb-1.5 text-[11px] text-white/60 animate-fade-in">
          <span className="flex gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:0ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:150ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:300ms]" />
          </span>
          <span className="font-medium">
            {activeTypers.length === 1
              ? `${activeTypers[0]} yazıyor...`
              : activeTypers.length === 2
              ? `${activeTypers[0]} ve ${activeTypers[1]} yazıyor...`
              : `${activeTypers.length} kişi yazıyor...`}
          </span>
        </div>
      )}

      {(showScrollBottom || pendingNewBelow > 0) && (
        <button
          type="button"
          onClick={() => {
            setPendingNewBelow(0);
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="absolute -top-12 right-2 z-20 px-3 py-1.5 rounded-full ui-accent-bg text-xs font-semibold flex items-center gap-1.5 shadow-xl border transition animate-fade-in"
          aria-label={t(language, 'scrollToBottom')}
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span>
            {pendingNewBelow > 0
              ? `${pendingNewBelow} ${t(language, 'newMessagesBelow')}`
              : t(language, 'scrollToBottom')}
          </span>
        </button>
      )}

      {replyingTo && (
        <div className="mb-2 px-4 py-2 rounded-2xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-between text-xs animate-fade-in">
          <div className="flex items-center gap-2 min-w-0">
            <CornerUpLeft className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="text-blue-300 font-semibold shrink-0">@{replyingTo.username}</span>
            <span className="text-white/60 truncate">{replyingTo.content}</span>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            className="text-white/40 hover:text-white p-1 rounded-full hover:bg-white/10 transition shrink-0"
            title="Yanıtı İptal Et"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isEmojiPickerOpen && !isMobileViewport && (
        <EmojiAndStickerPicker
          activeServer={activeServer || null}
          currentServerHost={currentServerHost}
          canManageChannels={canManageChannels}
          language={language}
          emojiGroups={emojiGroups}
          onInsertEmoji={(em) => setInputText((prev) => prev + em)}
          onSelectCustomEmoji={(att) => setPendingAttachments((prev) => [...prev, att])}
          onSendSticker={(st) => {
            sendMessage('', [
              { id: `stk-${Date.now()}`, name: `${st.name}.png`, size: 1024, type: 'image/png', url: st.imageUrl },
            ]);
          }}
          onAddSticker={addServerSticker}
          onDeleteSticker={deleteServerSticker}
          onClose={() => setIsEmojiPickerOpen(false)}
        />
      )}
      <BottomSheet isOpen={isEmojiPickerOpen && isMobileViewport} onClose={() => setIsEmojiPickerOpen(false)} title="Emoji & Çıkartmalar">
        <div className="relative [&>div]:static [&>div]:w-full [&>div]:border-0 [&>div]:shadow-none [&>div]:bg-transparent">
          <EmojiAndStickerPicker
            activeServer={activeServer || null}
            currentServerHost={currentServerHost}
            canManageChannels={canManageChannels}
            language={language}
            emojiGroups={emojiGroups}
            onInsertEmoji={(em) => {
              setInputText((prev) => prev + em);
              setIsEmojiPickerOpen(false);
            }}
            onSelectCustomEmoji={(att) => {
              setPendingAttachments((prev) => [...prev, att]);
              setIsEmojiPickerOpen(false);
            }}
            onSendSticker={(st) => {
              sendMessage('', [
                { id: `stk-${Date.now()}`, name: `${st.name}.png`, size: 1024, type: 'image/png', url: st.imageUrl },
              ]);
              setIsEmojiPickerOpen(false);
            }}
            onAddSticker={addServerSticker}
            onDeleteSticker={deleteServerSticker}
            onClose={() => setIsEmojiPickerOpen(false)}
          />
        </div>
      </BottomSheet>

      {channelCandidates.length > 0 && (
        <div
          data-testid="channel-autocomplete-popover"
          className="mb-2 rounded-2xl bg-[#131620]/95 border border-white/15 p-2 shadow-2xl backdrop-blur-xl space-y-0.5"
        >
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
            {t(language, 'channelSuggestions')}
          </div>
          {channelCandidates.map((ch, idx) => (
            <button
              key={ch.id}
              type="button"
              onMouseEnter={() => setChannelIndex(idx)}
              onClick={() => applyChannel(ch.name)}
              className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left transition ${
                idx === channelIndex ? 'bg-indigo-500/25 text-white' : 'hover:bg-white/10 text-white/80'
              }`}
            >
              <span className="text-xs font-bold text-indigo-200">#{ch.name}</span>
              <span className="text-[10px] text-white/40 uppercase">{ch.type}</span>
            </button>
          ))}
        </div>
      )}

      {mentionCandidates.length > 0 && (
        <div className="mb-2 rounded-2xl bg-[#131620]/95 border border-white/15 p-2 shadow-2xl backdrop-blur-xl space-y-0.5">
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
            Kullanıcı Etiketle (@)
          </div>
          {mentionCandidates.map((u, idx) => (
            <button
              key={u.id}
              type="button"
              onMouseEnter={() => setMentionIndex(idx)}
              onClick={() => applyMention(u.username)}
              className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left transition ${
                idx === mentionIndex ? 'bg-amber-500/20 text-white' : 'hover:bg-white/10 text-white/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-5 h-5 rounded-full overflow-hidden bg-white/10 shrink-0">
                  <AvatarView avatar={u.avatar} alt={u.username} fallback="👤" className="w-full h-full object-cover" />
                </div>
                <span className="text-xs font-bold">@{u.username}</span>
              </div>
              <span className={`text-[10px] ${u.status === 'offline' ? 'text-white/35' : 'text-emerald-400'}`}>
                {u.status === 'offline' ? 'Çevrimdışı' : 'Çevrimiçi'}
              </span>
            </button>
          ))}
        </div>
      )}

      {(emojiCandidates.length > 0 || builtInCandidates.length > 0) && (
        <div className="mb-2 rounded-2xl bg-[#131620]/95 border border-white/15 p-2 shadow-2xl backdrop-blur-xl space-y-1.5">
          {emojiCandidates.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
                Özel Sunucu Emojileri
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                {emojiCandidates.map((ce) => (
                  <button
                    key={ce.id}
                    type="button"
                    onClick={() => setInputText(applyEmojiAutocomplete(inputText, ce.name))}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left transition"
                  >
                    <img src={ce.url} alt={ce.name} className="w-5 h-5 object-contain rounded shrink-0" />
                    <span className="text-xs font-mono text-amber-200 truncate">:{ce.name}:</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {builtInCandidates.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
                Hızlı Emojiler (:)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                {builtInCandidates.map((bi) => (
                  <button
                    key={bi.name}
                    type="button"
                    onClick={() => setInputText(applyBuiltInEmojiAutocomplete(inputText, bi.emoji))}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-left transition"
                  >
                    <span className="text-base leading-none shrink-0">{bi.emoji}</span>
                    <span className="text-xs font-mono text-sky-200 truncate">:{bi.name}:</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {inputText.startsWith('/') && !inputText.includes(' ') && (
        <div className="mb-2 rounded-2xl bg-[#131620]/95 border border-white/15 p-2 shadow-2xl backdrop-blur-xl space-y-0.5">
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
            Slash Komutları
          </div>
          {SLASH_COMMANDS.filter((c) => c.cmd.startsWith(inputText.toLowerCase())).map((c) => (
            <button
              key={c.cmd}
              type="button"
              onClick={() => setInputText(c.cmd === '/temizle' ? '/temizle 10' : c.cmd)}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-white/10 text-left transition"
            >
              <span className="text-xs font-mono font-bold text-cyan-300">{c.cmd}</span>
              <span className="text-[11px] text-white/55">{c.desc}</span>
            </button>
          ))}
        </div>
      )}

      {activeChannel?.id && <OfflineQueueBanner channelId={activeChannel.id} />}
    </>
  );
};
