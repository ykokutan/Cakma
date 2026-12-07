import React from 'react';
import {
  BellOff,
  BookOpen,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Hash,
  LayoutGrid,
  Lock,
  Megaphone,
  MessagesSquare,
  MicOff,
  Pencil,
  Radio as StageRadioIcon,
  Shield as ChannelShieldIcon,
  Star,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Channel, Message, Server, User } from '../../types';
import type { NotificationLevel } from '../../utils/notificationPrefs';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { t, type AppLanguage } from '../../utils/i18n';
import { AvatarView } from '../AvatarView';

export function renderChannelTypeIcon(channel: Channel, isConnectedHere = false, isMutedPref = false) {
  if (channel.type === 'voice') {
    return (
      <Volume2
        className={`w-4 h-4 shrink-0 ${isConnectedHere ? 'text-emerald-400' : 'opacity-70'}`}
      />
    );
  }
  if (channel.type === 'announcement') {
    return (
      <Megaphone
        className={`w-4 h-4 shrink-0 text-amber-400 ${isMutedPref ? 'opacity-40' : ''}`}
      />
    );
  }
  if (channel.type === 'forum') {
    return (
      <MessagesSquare
        className={`w-4 h-4 shrink-0 text-cyan-400 ${isMutedPref ? 'opacity-40' : ''}`}
      />
    );
  }
  if (channel.type === 'wiki') {
    return (
      <BookOpen
        className={`w-4 h-4 shrink-0 text-emerald-400 ${isMutedPref ? 'opacity-40' : ''}`}
      />
    );
  }
  if (channel.type === 'kanban') {
    return (
      <LayoutGrid
        className={`w-4 h-4 shrink-0 text-indigo-400 ${isMutedPref ? 'opacity-40' : ''}`}
      />
    );
  }
  return <Hash className={`w-4 h-4 shrink-0 ${isMutedPref ? 'opacity-40' : 'opacity-70'}`} />;
}

export interface NonVoiceChannelRowProps {
  channel: Channel;
  siblings: Channel[];
  idx: number;
  activeServer: Server;
  activeChannel: Channel | null;
  language: AppLanguage;
  canManageChannels: boolean;
  unreadCounts: Record<string, number>;
  mentionCounts: Record<string, number>;
  notificationPrefs: Record<string, NotificationLevel>;
  drafts: Record<string, string>;
  messagesMap: Record<string, Message[]>;
  draggingChannelId: string | null;
  dragOverChannelTargetId: string | null;
  favoriteChannelIds: string[];
  setDraggingChannelId: (id: string | null) => void;
  setDragOverChannelTargetId: (id: string | null) => void;
  setDragOverCategoryId: (id: string | null | undefined) => void;
  setChannelMenu: (menu: { channel: Channel; x: number; y: number } | null) => void;
  setPermChannel: (ch: Channel | null) => void;
  handleChannelReorderDrop: (targetChannelId: string | null, targetCategoryId: string | null) => void;
  handleToggleFavorite: (chId: string) => void;
  selectChannel: (channelId: string) => void;
  reorderChannel: (serverId: string, channelId: string, direction: 'up' | 'down') => void;
  jumpToMessage: (channelId: string, messageId: string) => Promise<boolean> | void;
}

export const NonVoiceChannelRow: React.FC<NonVoiceChannelRowProps> = ({
  channel,
  siblings,
  idx,
  activeServer,
  activeChannel,
  language,
  canManageChannels,
  unreadCounts,
  mentionCounts,
  notificationPrefs,
  drafts,
  messagesMap,
  draggingChannelId,
  dragOverChannelTargetId,
  favoriteChannelIds,
  setDraggingChannelId,
  setDragOverChannelTargetId,
  setDragOverCategoryId,
  setChannelMenu,
  setPermChannel,
  handleChannelReorderDrop,
  handleToggleFavorite,
  selectChannel,
  reorderChannel,
  jumpToMessage,
}) => {
  const isActive = activeChannel?.id === channel.id;
  const unread = !isActive ? unreadCounts[channel.id] || 0 : 0;
  const mentions = !isActive ? mentionCounts[channel.id] || 0 : 0;
  const isMutedPref = notificationPrefs[channel.id] === 'muted';
  const isDropTarget = dragOverChannelTargetId === channel.id && draggingChannelId !== channel.id;
  const isFavorite = favoriteChannelIds.includes(channel.id);

  const chMsgs = messagesMap[channel.id] || [];
  const activeThreads = chMsgs
    .filter((m) => Array.isArray(m.threadMessages) && m.threadMessages.length > 0)
    .slice(-3)
    .reverse();

  return (
    <React.Fragment key={channel.id}>
      <div
        data-unread-channel={unread > 0 ? channel.id : undefined}
        draggable={canManageChannels && !channel.isTempCreatorChannel}
        onDragStart={(e) => {
          if (!canManageChannels || channel.isTempCreatorChannel) return;
          e.dataTransfer.setData('application/x-cakma-channel', channel.id);
          e.dataTransfer.effectAllowed = 'move';
          setDraggingChannelId(channel.id);
        }}
        onDragOver={(e) => {
          if (!draggingChannelId || draggingChannelId === channel.id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverChannelTargetId !== channel.id) setDragOverChannelTargetId(channel.id);
        }}
        onDragLeave={() => {
          if (dragOverChannelTargetId === channel.id) setDragOverChannelTargetId(null);
        }}
        onDrop={(e) => {
          if (!draggingChannelId || draggingChannelId === channel.id) return;
          e.preventDefault();
          handleChannelReorderDrop(channel.id, channel.categoryId ?? null);
        }}
        onDragEnd={() => {
          setDraggingChannelId(null);
          setDragOverChannelTargetId(null);
          setDragOverCategoryId(undefined);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setChannelMenu({
            channel,
            x: Math.max(8, Math.min(e.clientX, window.innerWidth - 220)),
            y: Math.max(8, Math.min(e.clientY, window.innerHeight - 200)),
          });
        }}
        className={`group w-full flex items-center justify-between gap-1 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
          isDropTarget
            ? 'border-t-2 border-indigo-400 bg-indigo-500/15 text-white'
            : isActive
            ? 'bg-gradient-to-r from-amber-500/20 via-teal-500/12 to-transparent text-white border border-amber-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_16px_rgba(245,158,11,0.14)]'
            : unread > 0
            ? 'text-white font-bold hover:bg-white/[0.06]'
            : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <button
          type="button"
          onClick={() => selectChannel(channel.id)}
          className="flex-1 flex items-center gap-2 min-w-0 text-left"
        >
          {canManageChannels && (
            <GripVertical className="w-3 h-3 text-white/25 opacity-0 group-hover:opacity-100 shrink-0 -ml-1 cursor-grab" />
          )}
          {renderChannelTypeIcon(channel, false, isMutedPref)}
          <span className={`truncate ${isMutedPref ? 'opacity-55' : ''}`}>{channel.name}</span>
          {channel.isPrivate && (
            <span title={t(language, 'privateChannel')}>
              <Lock className="w-3 h-3 text-amber-300 shrink-0" />
            </span>
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {isMutedPref && (
            <span title="Kanal bildirimleri sessize alındı" className="text-white/40 shrink-0">
              <BellOff className="w-3 h-3" />
            </span>
          )}
          {Boolean(drafts[channel.id]) && (
            <span title="Kaydedilmiş mesaj taslağı" className="text-amber-300/85 shrink-0">
              <Pencil className="w-3 h-3" />
            </span>
          )}
          {canManageChannels && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPermChannel(channel);
              }}
              className="hidden group-hover:flex w-5 h-5 rounded-md hover:bg-indigo-500/20 text-white/45 hover:text-indigo-300 items-center justify-center transition"
              title={t(language, 'channelPermissions')}
            >
              <ChannelShieldIcon className="w-3 h-3" />
            </button>
          )}
          {canManageChannels && siblings.length > 1 && (
            <div className="hidden group-hover:flex items-center gap-0.5 mr-0.5">
              {idx > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderChannel(activeServer.id, channel.id, 'up');
                  }}
                  className="p-0.5 rounded hover:bg-white/15 text-white/50 hover:text-white transition"
                  title="Yukarı Taşı"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
              )}
              {idx < siblings.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderChannel(activeServer.id, channel.id, 'down');
                  }}
                  className="p-0.5 rounded hover:bg-white/15 text-white/50 hover:text-white transition"
                  title="Aşağı Taşı"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            data-favorite-toggle={channel.id}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleFavorite(channel.id);
            }}
            className={`w-5 h-5 rounded-md hover:bg-white/10 flex items-center justify-center transition ${
              isFavorite
                ? 'opacity-100 text-amber-300'
                : 'opacity-0 group-hover:opacity-100 focus:opacity-100 text-white/40 hover:text-amber-300'
            }`}
            title={isFavorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
            aria-label={isFavorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
          >
            <Star className={`w-3 h-3 ${isFavorite ? 'fill-amber-300' : ''}`} />
          </button>
          {mentions > 0 ? (
            <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-bold shrink-0 shadow">
              @{mentions > 99 ? '99+' : mentions}
            </span>
          ) : unread > 0 ? (
            <span className="px-1.5 py-0.2 rounded-full bg-cyan-500/80 text-white text-[10px] font-bold shrink-0">
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </div>
      </div>

      {activeThreads.length > 0 && (
        <div className="ml-5 pl-2.5 border-l border-white/10 space-y-0.5 mt-0.5 mb-1">
          {activeThreads.map((tMsg) => {
            const snippet = (tMsg.content || '').replace(/\s+/g, ' ').trim().slice(0, 26) || 'Alt Konu';
            return (
              <button
                key={`thread-${tMsg.id}`}
                type="button"
                onClick={() => {
                  selectChannel(channel.id);
                  void jumpToMessage(channel.id, tMsg.id);
                }}
                className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-[11px] text-white/55 hover:text-cyan-200 hover:bg-white/[0.05] transition text-left"
                title={tMsg.content || 'Alt Konu'}
              >
                <span className="truncate">↳ {snippet}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-cyan-500/15 text-cyan-300 text-[9px] font-bold shrink-0">
                  {tMsg.threadMessages?.length || 0}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </React.Fragment>
  );
};

export interface VoiceChannelRowProps {
  channel: Channel;
  siblings: Channel[];
  idx: number;
  activeServer: Server;
  activeChannel: Channel | null;
  currentUser: User | null;
  onlineUsers: User[];
  connectedVoiceChannelId: string | null;
  isSpeaking: boolean;
  isScreenSharing: boolean;
  language: AppLanguage;
  canManageChannels: boolean;
  draggingUserId: string | null;
  dragOverChannelId: string | null;
  draggingChannelId: string | null;
  dragOverChannelTargetId: string | null;
  favoriteChannelIds: string[];
  setDraggingUserId: (id: string | null) => void;
  setDragOverChannelId: (id: string | null) => void;
  setDraggingChannelId: (id: string | null) => void;
  setDragOverChannelTargetId: (id: string | null) => void;
  setDragOverCategoryId: (id: string | null | undefined) => void;
  setChannelMenu: (menu: { channel: Channel; x: number; y: number } | null) => void;
  setPermChannel: (ch: Channel | null) => void;
  setVoiceUserMenu: (menu: { user: User; x: number; y: number } | null) => void;
  setHoveredStreamPreview: React.Dispatch<
    React.SetStateAction<{
      channelId: string;
      channelName: string;
      top: number;
      left: number;
      items: Array<{ userId: string; username: string; dataUrl: string; updatedAt: number }>;
      loading: boolean;
    } | null>
  >;
  handleChannelReorderDrop: (targetChannelId: string | null, targetCategoryId: string | null) => void;
  handleVoiceChannelClick: (channel: Channel) => void;
  handleToggleFavorite: (chId: string) => void;
  moveVoiceUser: (userId: string, channelId: string) => void;
  reorderChannel: (serverId: string, channelId: string, direction: 'up' | 'down') => void;
}

export const VoiceChannelRow: React.FC<VoiceChannelRowProps> = ({
  channel,
  siblings,
  idx,
  activeServer,
  activeChannel,
  currentUser,
  onlineUsers,
  connectedVoiceChannelId,
  isSpeaking,
  isScreenSharing,
  language,
  canManageChannels,
  draggingUserId,
  dragOverChannelId,
  draggingChannelId,
  dragOverChannelTargetId,
  favoriteChannelIds,
  setDraggingUserId,
  setDragOverChannelId,
  setDraggingChannelId,
  setDragOverChannelTargetId,
  setDragOverCategoryId,
  setChannelMenu,
  setPermChannel,
  setVoiceUserMenu,
  setHoveredStreamPreview,
  handleChannelReorderDrop,
  handleVoiceChannelClick,
  handleToggleFavorite,
  moveVoiceUser,
  reorderChannel,
}) => {
  const isConnectedHere = connectedVoiceChannelId === channel.id;
  const isViewingHere = activeChannel?.id === channel.id;
  const usersInChannel = onlineUsers.filter((u) => u.currentVoiceChannelId === channel.id);

  const isLocked = Boolean(channel.password || channel.isLocked);
  const isTempCreator = Boolean(channel.isTempCreatorChannel || channel.name.includes('➕ Oda Kur'));
  const isUserDropTarget = dragOverChannelId === channel.id && !isTempCreator;
  const isChannelDropTarget =
    !isUserDropTarget && dragOverChannelTargetId === channel.id && draggingChannelId !== channel.id;
  const canMoveOthers = currentUser?.role === 'admin' || isUserServerOwner(currentUser, activeServer);

  return (
    <div
      key={channel.id}
      draggable={canManageChannels && !isTempCreator}
      onDragStart={(e) => {
        if (draggingUserId || !canManageChannels || isTempCreator) return;
        e.dataTransfer.setData('application/x-cakma-channel', channel.id);
        e.dataTransfer.effectAllowed = 'move';
        setDraggingChannelId(channel.id);
      }}
      onDragOver={(e) => {
        if (draggingUserId && !isTempCreator) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverChannelId !== channel.id) setDragOverChannelId(channel.id);
          return;
        }
        if (draggingChannelId && draggingChannelId !== channel.id) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverChannelTargetId !== channel.id) setDragOverChannelTargetId(channel.id);
        }
      }}
      onDragLeave={(e) => {
        if (dragOverChannelId === channel.id && !e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragOverChannelId(null);
        }
        if (dragOverChannelTargetId === channel.id) {
          setDragOverChannelTargetId(null);
        }
      }}
      onDrop={(e) => {
        const uid = e.dataTransfer.getData('text/plain') || draggingUserId;
        if (uid) {
          e.preventDefault();
          setDraggingUserId(null);
          setDragOverChannelId(null);
          if (!isTempCreator) {
            moveVoiceUser(uid, channel.id);
          }
          return;
        }
        if (draggingChannelId && draggingChannelId !== channel.id) {
          e.preventDefault();
          handleChannelReorderDrop(channel.id, channel.categoryId ?? null);
        }
      }}
      onDragEnd={() => {
        setDraggingChannelId(null);
        setDragOverChannelTargetId(null);
        setDragOverCategoryId(undefined);
      }}
      className="space-y-1"
    >
      <div
        onMouseEnter={(e) => {
          if (!usersInChannel.some((u) => u.isScreenSharing)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHoveredStreamPreview({
            channelId: channel.id,
            channelName: channel.name,
            top: Math.max(12, Math.min(rect.top, window.innerHeight - 230)),
            left: Math.min(rect.right + 10, window.innerWidth - 290),
            items: [],
            loading: true,
          });
        }}
        onMouseLeave={() => {
          setHoveredStreamPreview((prev) => (prev?.channelId === channel.id ? null : prev));
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setChannelMenu({
            channel,
            x: Math.max(8, Math.min(e.clientX, window.innerWidth - 220)),
            y: Math.max(8, Math.min(e.clientY, window.innerHeight - 200)),
          });
        }}
        className={`group w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
          isUserDropTarget
            ? 'bg-indigo-500/20 text-white border border-indigo-400/60 ring-2 ring-indigo-400/30 shadow-[0_0_16px_rgba(99,102,241,0.28)]'
            : isChannelDropTarget
            ? 'border-t-2 border-indigo-400 bg-indigo-500/15 text-white'
            : isConnectedHere
            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
            : isViewingHere
            ? 'bg-white/10 text-white'
            : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <button
          type="button"
          onClick={() => handleVoiceChannelClick(channel)}
          className="flex-1 flex items-center gap-2 truncate text-left"
        >
          {canManageChannels && !isTempCreator && (
            <GripVertical className="w-3 h-3 text-white/25 opacity-0 group-hover:opacity-100 shrink-0 -ml-1 cursor-grab" />
          )}
          {channel.type === 'stage' ? (
            <StageRadioIcon
              className={`w-4 h-4 shrink-0 ${isConnectedHere ? 'text-purple-300' : 'text-purple-400/80'}`}
            />
          ) : (
            <Volume2 className={`w-4 h-4 shrink-0 ${isConnectedHere ? 'text-emerald-400' : 'opacity-70'}`} />
          )}
          <span className="truncate">{channel.name}</span>
          {channel.isPrivate && (
            <span title={t(language, 'privateChannel')}>
              <Lock className="w-3 h-3 text-amber-300 shrink-0" />
            </span>
          )}
          {isLocked && (
            <span title="Korumalı Ses Odası">
              <Lock className="w-3 h-3 text-amber-400 shrink-0" />
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {canManageChannels && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPermChannel(channel);
              }}
              className="hidden group-hover:flex w-5 h-5 rounded-md hover:bg-indigo-500/20 text-white/45 hover:text-indigo-300 items-center justify-center transition"
              title={t(language, 'channelPermissions')}
            >
              <ChannelShieldIcon className="w-3 h-3" />
            </button>
          )}
          {canManageChannels && siblings.length > 1 && (
            <div className="hidden group-hover:flex items-center gap-0.5">
              {idx > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderChannel(activeServer.id, channel.id, 'up');
                  }}
                  className="p-0.5 rounded hover:bg-white/15 text-white/50 hover:text-white transition"
                  title="Yukarı Taşı"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
              )}
              {idx < siblings.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderChannel(activeServer.id, channel.id, 'down');
                  }}
                  className="p-0.5 rounded hover:bg-white/15 text-white/50 hover:text-white transition"
                  title="Aşağı Taşı"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          {!isTempCreator && (
            <button
              type="button"
              data-favorite-toggle={channel.id}
              onClick={(e) => {
                e.stopPropagation();
                handleToggleFavorite(channel.id);
              }}
              className={`w-5 h-5 rounded-md hover:bg-white/10 flex items-center justify-center transition ${
                favoriteChannelIds.includes(channel.id)
                  ? 'opacity-100 text-amber-300'
                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100 text-white/40 hover:text-amber-300'
              }`}
              title={favoriteChannelIds.includes(channel.id) ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
              aria-label={favoriteChannelIds.includes(channel.id) ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
            >
              <Star className={`w-3 h-3 ${favoriteChannelIds.includes(channel.id) ? 'fill-amber-300' : ''}`} />
            </button>
          )}
          {usersInChannel.some((u) => u.isScreenSharing) && (
            <Tv className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
          )}
          {(usersInChannel.length > 0 || (channel.userLimit && channel.userLimit > 0)) && (
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                channel.userLimit && channel.userLimit > 0 && usersInChannel.length >= channel.userLimit
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 font-semibold'
                  : 'bg-white/10 text-white/80'
              }`}
              title={channel.userLimit && channel.userLimit > 0 ? `Oda Limiti: ${usersInChannel.length}/${channel.userLimit}` : undefined}
            >
              {channel.userLimit && channel.userLimit > 0
                ? `${usersInChannel.length}/${channel.userLimit}`
                : usersInChannel.length}
            </span>
          )}
        </div>
      </div>

      {usersInChannel.length > 0 && (
        <div className="pl-6 pr-1 space-y-1">
          {usersInChannel.map((user) => {
            const isThisMe = user.id === currentUser?.id;
            const speaking = isThisMe ? isSpeaking : user.isSpeaking;
            const canDragUser = isThisMe || canMoveOthers;

            return (
              <div
                key={user.id}
                draggable={canDragUser}
                onDragStart={(e) => {
                  e.stopPropagation();
                  if (!canDragUser) return;
                  e.dataTransfer.setData('text/plain', user.id);
                  e.dataTransfer.effectAllowed = 'move';
                  setDraggingUserId(user.id);
                }}
                onDragEnd={(e) => {
                  e.stopPropagation();
                  setDraggingUserId(null);
                  setDragOverChannelId(null);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setVoiceUserMenu({
                    user,
                    x: Math.max(8, Math.min(e.clientX, window.innerWidth - 270)),
                    y: Math.max(8, Math.min(e.clientY, window.innerHeight - 340)),
                  });
                }}
                className={`flex items-center justify-between px-2.5 py-1 rounded-lg text-xs transition ${
                  canDragUser ? 'cursor-grab active:cursor-grabbing' : 'cursor-context-menu'
                } ${draggingUserId === user.id ? 'opacity-45 scale-95' : ''} ${
                  speaking ? 'bg-emerald-500/10 text-emerald-400 font-medium' : 'text-white/70 hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <div
                    className={`w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-[11px] transition overflow-hidden shrink-0 ${
                      speaking ? 'ios-halo-subtle' : ''
                    }`}
                  >
                    <AvatarView avatar={user.avatar} alt={user.username} fallback="👤" className="w-full h-full object-cover" />
                  </div>
                  <span className="truncate">{user.username}</span>
                </div>

                <div className="flex items-center gap-1">
                  {(isThisMe ? isScreenSharing : user.isScreenSharing) && (
                    <span className="text-[9px] bg-blue-500 text-white px-1 rounded font-bold">YAYIN</span>
                  )}
                  {user.isMuted && (
                    <span title={user.isServerMuted ? 'Sunucudan Susturuldu' : 'Mikrofon Kapalı'}>
                      <MicOff className={`w-3 h-3 ${user.isServerMuted ? 'text-rose-500 animate-pulse' : 'text-red-400'}`} />
                    </span>
                  )}
                  {user.isDeafened && <VolumeX className="w-3 h-3 text-red-400" />}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
