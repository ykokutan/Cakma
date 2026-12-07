import React from 'react';
import {
  BarChart2,
  ChevronDown,
  FileText,
  FolderPlus,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Sliders,
  UserPlus,
} from 'lucide-react';
import { appPrompt } from '../../utils/appDialogs';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { t, type AppLanguage } from '../../utils/i18n';
import type { Server, User } from '../../types';
import { isImageAvatar } from '../AvatarView';

export interface ChannelSidebarServerHeaderProps {
  language: AppLanguage;
  activeServer: Server;
  currentUser: User | null;
  canManageChannels: boolean;
  isDropdownOpen: boolean;
  setIsDropdownOpen: (v: boolean) => void;
  confirmLeaveServer: boolean;
  setConfirmLeaveServer: (v: boolean) => void;
  onOpenServerSettings: () => void;
  onOpenAnalytics: () => void;
  onOpenTickets: () => void;
  onOpenCreateChannel: (
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban',
    categoryId?: string | null
  ) => void;
  createCategory: (serverId: string, name: string) => void;
  onStartInviteModal: () => Promise<void> | void;
  updateServerNickname: (serverId: string, nickname: string) => void;
  leaveServer: (serverId: string) => Promise<unknown> | void;
}

export const ChannelSidebarServerHeader: React.FC<ChannelSidebarServerHeaderProps> = ({
  language,
  activeServer,
  currentUser,
  canManageChannels,
  isDropdownOpen,
  setIsDropdownOpen,
  confirmLeaveServer,
  setConfirmLeaveServer,
  onOpenServerSettings,
  onOpenAnalytics,
  onOpenTickets,
  onOpenCreateChannel,
  createCategory,
  onStartInviteModal,
  updateServerNickname,
  leaveServer,
}) => {
  return (
    <>
      <header
        onClick={() => {
          if (activeServer.id !== 'direct-messages') {
            setIsDropdownOpen(!isDropdownOpen);
            setConfirmLeaveServer(false);
          }
        }}
        className={`relative border-b border-white/[0.06] flex items-end justify-between font-semibold text-white/90 shadow-sm hover:brightness-110 cursor-pointer transition select-none overflow-hidden ${
          activeServer.id !== 'direct-messages' && activeServer.bannerImage ? 'h-24 p-3.5' : 'h-14 px-4 items-center'
        }`}
      >
        {activeServer.id !== 'direct-messages' && activeServer.bannerImage && (
          <>
            <img
              src={activeServer.bannerImage}
              alt={activeServer.name}
              className="absolute inset-0 w-full h-full object-cover"
              draggable={false}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />
          </>
        )}
        <div className="relative z-10 flex items-center gap-2 truncate">
          {activeServer.id === 'direct-messages' ? (
            <MessageCircle className="w-4 h-4 text-blue-400 shrink-0" />
          ) : isImageAvatar(activeServer.icon) ? (
            <img
              src={activeServer.icon}
              alt={activeServer.name}
              className="w-6 h-6 rounded-lg object-cover shrink-0 border border-white/20 shadow"
              draggable={false}
            />
          ) : (
            <span className="text-base shrink-0">{activeServer.icon || '💬'}</span>
          )}
          <span className="truncate tracking-tight font-bold text-sm drop-shadow">{activeServer.name}</span>
        </div>
        {activeServer.id !== 'direct-messages' && (
          <div className="relative z-10 w-6 h-6 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center shrink-0">
            <ChevronDown className={`w-3.5 h-3.5 text-white/80 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
          </div>
        )}
      </header>

      {isDropdownOpen && activeServer.id !== 'direct-messages' && (
        <div className="mx-3 mt-2 p-1.5 rounded-2xl bg-[#18191f]/95 backdrop-blur-xl border border-white/10 shadow-2xl space-y-1 animate-fade-in z-30">
          <button
            type="button"
            onClick={() => {
              setIsDropdownOpen(false);
              onOpenServerSettings();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-blue-400" />
              <span>Sunucu Ayarları</span>
            </div>
            <span className="text-[10px] text-white/40">Roller &amp; Detay</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsDropdownOpen(false);
              onOpenAnalytics();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition"
          >
            <div className="flex items-center gap-2">
              <BarChart2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Sunucu Analitiği</span>
            </div>
            <span className="text-[10px] text-emerald-400 font-mono">Canlı</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsDropdownOpen(false);
              onOpenTickets();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition"
          >
            <div className="flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              <span>Destek &amp; Başvurular</span>
            </div>
            <span className="text-[10px] text-amber-300/80">Ticket</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsDropdownOpen(false);
              onOpenCreateChannel('text');
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition"
          >
            <div className="flex items-center gap-2">
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Kanal Oluştur</span>
            </div>
          </button>

          {canManageChannels && (
            <button
              type="button"
              onClick={async () => {
                setIsDropdownOpen(false);
                const catName = await appPrompt({
                  title: t(language, 'createCategory'),
                  message: 'Yeni kategori adını girin:',
                  placeholder: 'Örn: Sohbet & Topluluk',
                  confirmLabel: 'Oluştur',
                });
                if (catName && catName.trim()) {
                  createCategory(activeServer.id, catName.trim());
                }
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition"
            >
              <div className="flex items-center gap-2">
                <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                <span>{t(language, 'createCategory')}</span>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsDropdownOpen(false);
              void onStartInviteModal();
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-3.5 h-3.5 text-indigo-400" />
              <span>Davet Linki Oluştur</span>
            </div>
            <span className="text-[10px] text-indigo-300">Paylaş</span>
          </button>

          {currentUser && activeServer.id !== 'direct-messages' && (
            <button
              type="button"
              onClick={async () => {
                setIsDropdownOpen(false);
                const meMember = activeServer.members?.find(
                  (m) =>
                    m.username.toLowerCase() === currentUser.username.toLowerCase() ||
                    m.userId === currentUser.id
                );
                const next = await appPrompt({
                  title: 'Sunucu Takma Adım',
                  message: `${activeServer.name} sunucusunda görünecek takma adınızı yazın (temizlemek için boş bırakın):`,
                  defaultValue: meMember?.nickname || '',
                  placeholder: currentUser.username,
                  confirmLabel: 'Kaydet',
                });
                if (next !== null) {
                  updateServerNickname(activeServer.id, next.trim());
                }
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 transition"
            >
              <div className="flex items-center gap-2">
                <Pencil className="w-3.5 h-3.5 text-cyan-400" />
                <span>Sunucu Takma Adım</span>
              </div>
              <span className="text-[10px] text-cyan-300 truncate max-w-[90px]">
                {activeServer.members?.find(
                  (m) =>
                    m.username.toLowerCase() === currentUser.username.toLowerCase() ||
                    m.userId === currentUser.id
                )?.nickname || currentUser.username}
              </span>
            </button>
          )}

          {currentUser && !isUserServerOwner(currentUser, activeServer) && (
            <div className="pt-1 mt-1 border-t border-white/10">
              {confirmLeaveServer ? (
                <div className="flex items-center justify-between gap-1.5 px-2 py-1.5">
                  <span className="text-[11px] text-rose-300 font-semibold">Emin misin?</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setConfirmLeaveServer(false)}
                      className="px-2 py-1 rounded-lg bg-white/10 text-[10px] text-white/75"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setIsDropdownOpen(false);
                        setConfirmLeaveServer(false);
                        await leaveServer(activeServer.id);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-[10px] font-bold text-white"
                    >
                      Ayrıl
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmLeaveServer(true)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/15 transition"
                >
                  <div className="flex items-center gap-2">
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sunucudan Ayrıl</span>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};
