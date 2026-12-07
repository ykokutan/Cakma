import React from 'react';
import {
  Bookmark,
  Calendar,
  Download,
  FileText,
  Gamepad2,
  Image as ImageIcon,
  Inbox,
  Maximize2,
  Minimize2,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import type { Channel, Message, Server } from '../../types';
import type { ClientConversationDigest } from '../../utils/clientSummarizer';
import { t, type AppLanguage } from '../../utils/i18n';

export interface ChatChannelToolsMenuProps {
  language: AppLanguage;
  activeServer: Server;
  activeChannel: Channel;
  isDirectSpace: boolean;
  messages: Message[];
  bookmarkedMessages: Message[];
  canBulkDelete: boolean;
  bulkSelectMode: boolean;
  isSummarizing: boolean;
  isZenMode: boolean;
  onToggleZenMode?: () => void;
  onSummarize: () => Promise<void> | void;
  onOpenGlobalInbox: () => void;
  onToggleBulkSelect: () => void;
  onOpenMediaModal: () => void;
  onOpenBookmarksModal: () => void;
  onOpenChatMiniGames: () => void;
  onOpenCollabPad?: () => void;
  onOpenLeaderboard: () => void;
  onOpenEventsModal: () => void;
  onExportTranscript: (format: 'md' | 'json') => void;
  onCloseToolsMenu: () => void;
  onOpenSummaryModal?: (summary: { digest: ClientConversationDigest; isE2eeLocalOnly: boolean }) => void;
}

export const ChatChannelToolsMenu: React.FC<ChatChannelToolsMenuProps> = ({
  language,
  activeServer,
  activeChannel,
  isDirectSpace,
  messages,
  bookmarkedMessages,
  canBulkDelete,
  bulkSelectMode,
  isSummarizing,
  isZenMode,
  onToggleZenMode,
  onSummarize,
  onOpenGlobalInbox,
  onToggleBulkSelect,
  onOpenMediaModal,
  onOpenBookmarksModal,
  onOpenChatMiniGames,
  onOpenCollabPad,
  onOpenLeaderboard,
  onOpenEventsModal,
  onExportTranscript,
  onCloseToolsMenu,
}) => {
  return (
    <div className="space-y-2.5 text-xs text-white">
      <div className="space-y-0.5">
        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          Görünüm &amp; Akıllı Araçlar
        </div>
        {onToggleZenMode && (
          <button
            type="button"
            onClick={() => {
              onToggleZenMode();
              onCloseToolsMenu();
            }}
            className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
          >
            <span className="flex items-center gap-2.5">
              {isZenMode ? (
                <Minimize2 className="w-4 h-4 text-cyan-300 shrink-0" />
              ) : (
                <Maximize2 className="w-4 h-4 text-cyan-300 shrink-0" />
              )}
              <span>Zen / Odak Modu</span>
            </span>
            <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white/60 font-mono">Ctrl+\</kbd>
          </button>
        )}
        {activeChannel.type !== 'wiki' && activeChannel.type !== 'kanban' && (
          <button
            type="button"
            disabled={isSummarizing || messages.length === 0}
            onClick={() => {
              void onSummarize();
              onCloseToolsMenu();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left disabled:opacity-40"
          >
            <Sparkles className={`w-4 h-4 text-indigo-300 shrink-0 ${isSummarizing ? 'animate-spin' : ''}`} />
            <span>{isSummarizing ? 'Özetleniyor...' : 'Özetle (Ben yokken ne oldu?)'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onOpenGlobalInbox();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <Inbox className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>Gelen Kutusu &amp; Global Arama</span>
        </button>
        {canBulkDelete && (
          <button
            type="button"
            onClick={() => {
              onToggleBulkSelect();
              onCloseToolsMenu();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition text-left ${
              bulkSelectMode ? 'bg-rose-500/20 text-rose-200' : 'hover:bg-white/10'
            }`}
          >
            <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{bulkSelectMode ? 'Toplu Silmeyi Kapat' : 'Mesajları Toplu Seç ve Sil'}</span>
          </button>
        )}
      </div>

      <div className="border-t border-white/10 pt-2 space-y-0.5">
        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          Topluluk &amp; Medya
        </div>
        <button
          type="button"
          onClick={() => {
            onOpenMediaModal();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <ImageIcon className="w-4 h-4 text-pink-400 shrink-0" />
          <span>Medya &amp; Dosya Galerisi</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenBookmarksModal();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <span className="flex items-center gap-2.5">
            <Bookmark className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Kaydedilen Mesajlar</span>
          </span>
          {bookmarkedMessages.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
              {bookmarkedMessages.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenChatMiniGames();
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <Gamepad2 className="w-4 h-4 text-purple-400 shrink-0" />
          <span>Aktiviteler &amp; Mini Oyunlar</span>
        </button>
        {onOpenCollabPad && (
          <button
            type="button"
            onClick={() => {
              onOpenCollabPad();
              onCloseToolsMenu();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
          >
            <FileText className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Ortak Kod &amp; Not Defteri</span>
          </button>
        )}
        {activeServer && !isDirectSpace && (
          <>
            <button
              type="button"
              onClick={() => {
                onOpenLeaderboard();
                onCloseToolsMenu();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
            >
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Sunucu Liderlik Tablosu</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenEventsModal();
                onCloseToolsMenu();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
            >
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Sunucu Etkinlikleri</span>
            </button>
          </>
        )}
      </div>

      <div className="border-t border-white/10 pt-2 space-y-0.5">
        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          Dışa Aktarım
        </div>
        <button
          type="button"
          onClick={() => {
            onExportTranscript('md');
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <Download className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>{t(language, 'exportTranscript')} (.md)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onExportTranscript('json');
            onCloseToolsMenu();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
        >
          <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>{t(language, 'exportTranscript')} (.json)</span>
        </button>
      </div>
    </div>
  );
};
