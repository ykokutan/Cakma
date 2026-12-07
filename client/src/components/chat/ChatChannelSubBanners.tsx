import React from 'react';
import { BarChart2, Edit2, Hash, Megaphone, MessageCircle, ShieldAlert, Tag, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { MessageSkeletonList } from './MessageSkeletonList';
import { t } from '../../utils/i18n';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { acknowledgePeerKeyChange } from '../../utils/e2eeTofu';
import { appConfirm, appToast } from '../../utils/appDialogs';
import type { GroupDmRoom, User } from '../../types';

export interface ChatTofuAndNoticeBannersProps {
  isDM: boolean;
  dmPartner: User | null | undefined;
  dmPeerPublicKey: string | undefined;
  dmKeyChanged: boolean;
  onOpenSafetyModal: () => void;
  onBumpTofuAck: () => void;
  onStartEditNotice: (noticeText: string, topicText: string) => void;
}

export const ChatTofuAndNoticeBanners: React.FC<ChatTofuAndNoticeBannersProps> = ({
  isDM,
  dmPartner,
  dmPeerPublicKey,
  dmKeyChanged,
  onOpenSafetyModal,
  onBumpTofuAck,
  onStartEditNotice,
}) => {
  const { currentUser } = useAuth();
  const { activeServer, activeChannel } = useChat();
  const { updateChannelNotice } = useWorkspace();

  return (
    <>
      {isDM && dmPartner && dmPeerPublicKey && dmKeyChanged && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-400/35 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100 shrink-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="truncate">
              <strong>E2EE Güvenlik Uyarısı:</strong> @{dmPartner.username} kullanıcısının şifreleme anahtarı değişti.
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button type="button" onClick={onOpenSafetyModal} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition">
              Güvenlik Numarası
            </button>
            <button
              type="button"
              onClick={() => {
                acknowledgePeerKeyChange(dmPartner.username, dmPeerPublicKey);
                onBumpTofuAck();
                appToast(`@${dmPartner.username} yeni E2EE anahtarı onaylandı.`, 'success');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[11px] font-bold text-black transition"
            >
              Yeni Anahtarı Onayla
            </button>
          </div>
        </div>
      )}

      {activeServer && activeChannel && activeServer.id !== 'direct-messages' && (
        <div className="relative z-10 border-b border-white/[0.06] bg-[#141418]/90 backdrop-blur-md px-6 py-2 flex items-center justify-between text-xs transition select-none">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {activeChannel.stickyNotice ? (
              <div className="flex items-center gap-2 truncate">
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold text-[10px] flex items-center gap-1 border border-amber-500/30 shrink-0">📌 Sabit Duyuru</span>
                <span className="text-white/90 font-medium truncate">{activeChannel.stickyNotice.text}</span>
                <span className="text-white/40 text-[11px] shrink-0 hidden sm:inline">• @{activeChannel.stickyNotice.author} ({activeChannel.stickyNotice.updatedAt})</span>
              </div>
            ) : activeChannel.topic ? (
              <div className="flex items-center gap-2 text-white/70 truncate">
                <Tag className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="truncate">{activeChannel.topic}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-white/40 text-[11px]">
                <Tag className="w-3.5 h-3.5 text-white/30 shrink-0" />
                <span>Bu kanal için henüz konu veya sabit duyuru belirlenmedi.</span>
              </div>
            )}
          </div>
          {(currentUser?.role === 'admin' || isUserServerOwner(currentUser, activeServer)) && (
            <div className="flex items-center gap-1.5 shrink-0 pl-3">
              <button
                onClick={() => onStartEditNotice(activeChannel.stickyNotice?.text || '', activeChannel.topic || '')}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-[11px] font-medium flex items-center gap-1 transition"
                title="Sabit Duyuru veya Kanal Başlığını Düzenle"
              >
                <Edit2 className="w-3 h-3 text-blue-400" />
                <span>{activeChannel.stickyNotice ? 'Düzenle' : 'Duyuru / Başlık Ekle'}</span>
              </button>
              {activeChannel.stickyNotice && (
                <button
                  onClick={async () => {
                    if (await appConfirm({ title: 'Duyuruyu Kaldır', message: 'Sabit duyuruyu kaldırmak istediğinize emin misiniz?', danger: true, confirmLabel: 'Kaldır' })) {
                      updateChannelNotice(activeServer.id, activeChannel.id, null);
                    }
                  }}
                  className="p-1 rounded-lg bg-white/5 hover:bg-red-500/20 text-white/50 hover:text-red-400 transition"
                  title="Sabit Duyuruyu Kaldır"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export interface ChatWelcomeAndPaginationProps {
  isDM: boolean;
  isGroupDM: boolean;
  isDirectSpace: boolean;
  dmPartner: User | null | undefined;
  activeGroupDm: GroupDmRoom | null | undefined;
  isAnnouncementReadOnly: boolean;
  filteredCount: number;
  visibleMsgCount: number;
  searchQuery: string;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  onOpenPollModal: () => void;
  onShowMoreLocal: () => void;
}

export const ChatWelcomeAndPagination: React.FC<ChatWelcomeAndPaginationProps> = ({
  isDM,
  isGroupDM,
  isDirectSpace,
  dmPartner,
  activeGroupDm,
  isAnnouncementReadOnly,
  filteredCount,
  visibleMsgCount,
  searchQuery,
  composerRef,
  onOpenPollModal,
  onShowMoreLocal,
}) => {
  const { language } = useAuth();
  const { activeChannel, hasMoreMessages, isLoadingOlderMessages, requestOlderMessages } = useChat();
  const { messageDensity } = useWorkspace();
  if (!activeChannel) return null;

  return (
    <>
      <div className="pt-2 pb-6 border-b border-white/[0.06] space-y-2.5 select-none max-w-lg">
        <div className="w-14 h-14 rounded-2xl ui-accent-soft border flex items-center justify-center">
          {isGroupDM && activeGroupDm ? (
            <span className="text-2xl">{activeGroupDm.icon || '👥'}</span>
          ) : isDM ? (
            <MessageCircle className="w-7 h-7" />
          ) : activeChannel.type === 'announcement' ? (
            <Megaphone className="w-7 h-7 text-amber-300" />
          ) : (
            <Hash className="w-7 h-7" />
          )}
        </div>
        <h2 className="text-2xl font-bold text-white tracking-tight">
          {isGroupDM && activeGroupDm ? activeGroupDm.name : isDM ? `${dmPartner?.username || 'Sohbet'}` : `#${activeChannel.name}`}
        </h2>
        <p className="text-white/50 text-xs leading-relaxed">
          {isGroupDM && activeGroupDm
            ? `${activeGroupDm.members.length} üyeli özel grup sohbeti: ${activeGroupDm.members.join(', ')}`
            : isDM
            ? `Bu, ${dmPartner?.username || 'bu kullanıcı'} ile olan özel direkt mesajlaşma geçmişiniz. Mesaj gönderip dosya ve resim paylaşabilirsiniz.`
            : activeChannel.type === 'announcement'
            ? 'Bu bir duyuru kanalıdır. Önemli güncellemeler ve duyurular burada yayınlanır.'
            : 'Bu kanalın başlangıcındasınız. Sohbet etmek ve düşüncelerinizi paylaşmak için bir mesaj yazın.'}
        </p>
        {filteredCount === 0 && !searchQuery.trim() && !isAnnouncementReadOnly && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button type="button" onClick={() => composerRef.current?.focus()} className="px-3 py-1.5 rounded-xl ui-accent-bg text-xs font-semibold transition">
              {t(language, 'writeFirstMessage')}
            </button>
            {!isDirectSpace && (
              <button type="button" onClick={onOpenPollModal} className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white/80 transition flex items-center gap-1.5">
                <BarChart2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Anket Başlat</span>
              </button>
            )}
            <span className="text-[11px] text-white/40 px-2">
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono">Ctrl+K</kbd> Hızlı Geçiş
            </span>
          </div>
        )}
      </div>

      {isLoadingOlderMessages && <MessageSkeletonList compact={messageDensity === 'compact'} count={3} />}
      {activeChannel.id && hasMoreMessages[activeChannel.id] && filteredCount <= visibleMsgCount && (
        <div className="flex justify-center py-2">
          <button
            type="button"
            disabled={isLoadingOlderMessages}
            onClick={() => requestOlderMessages(activeChannel.id)}
            className="px-4 py-1.5 rounded-full bg-indigo-500/20 hover:bg-indigo-500/30 disabled:opacity-50 text-xs font-semibold text-indigo-200 transition border border-indigo-400/30"
          >
            {isLoadingOlderMessages ? 'Eski mesajlar yükleniyor...' : 'Sunucudan Daha Eski Mesajları Yükle (+50)'}
          </button>
        </div>
      )}
      {filteredCount > visibleMsgCount && (
        <div className="flex justify-center py-2">
          <button
            type="button"
            onClick={onShowMoreLocal}
            className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/80 transition border border-white/10"
          >
            Daha Eski Mesajları Göster (+50) • {filteredCount - visibleMsgCount} gizli
          </button>
        </div>
      )}
    </>
  );
};
