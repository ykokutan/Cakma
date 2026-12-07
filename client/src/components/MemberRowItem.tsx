import React, { memo } from 'react';
import { Volume2, Crown, Tv, Shield, Radio, Gamepad2, Headphones, Sparkles } from 'lucide-react';
import { User, ServerRole } from '../types';
import { AvatarView } from './AvatarView';
import { formatElapsedPlaytime } from '../utils/gameDetectionRules';
import { getNameGradientClass } from '../utils/cosmeticsCatalog';
import { StatusIndicator } from './StatusIndicator';

export interface MemberRowProps {
  user: User;
  isMe: boolean;
  userRole: ServerRole | null;
  isOwner: boolean;
  nickname?: string;
  voiceChannelName?: string;
  onSelect: (e: React.MouseEvent<HTMLDivElement>, payload: {
    user: User;
    role: ServerRole | null;
    isOwner: boolean;
    nickname?: string;
    voiceChannelName?: string;
  }) => void;
  onContext: (e: React.MouseEvent<HTMLDivElement>, user: User) => void;
}

export const MemberRowItem = memo<MemberRowProps>(function MemberRowItem({
  user,
  isMe,
  userRole,
  isOwner,
  nickname,
  voiceChannelName,
  onSelect,
  onContext,
}) {
  const displayName = nickname || user.username;
  const isOffline = user.status === 'offline';

  return (
    <div
      onClick={(e) => onSelect(e, { user, role: userRole, isOwner, nickname, voiceChannelName })}
      onContextMenu={(e) => onContext(e, user)}
      className={`flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-white/[0.06] cursor-pointer transition group ${
        isOffline ? 'opacity-55 hover:opacity-100' : ''
      }`}
      title={
        nickname
          ? `${nickname} (@${user.username}) profilini görüntüle (Sağ tık: işlemler)`
          : `${user.username} profilini görüntüle (Sağ tık: işlemler)`
      }
    >
      <div className="relative shrink-0">
        <div
          className={`w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-sm transition-all overflow-hidden ${
            user.isSpeaking ? 'ios-halo-subtle' : ''
          }`}
        >
          <AvatarView avatar={user.avatar} alt={user.username} fallback="🎮" />
        </div>
        <StatusIndicator
          status={user.status}
          size="sm"
          className="absolute -bottom-0.5 -right-0.5 ring-2 ring-[#0b0d14]"
        />
      </div>

      <div className="truncate flex-1">
        <div className="flex items-center gap-1.5">
          {userRole?.icon && (
            <span className="text-xs shrink-0" title={userRole.name}>
              {userRole.icon}
            </span>
          )}
          <span
            style={
              user.nameGradient && user.nameGradient !== 'none'
                ? undefined
                : userRole?.color
                ? { color: userRole.color }
                : undefined
            }
            className={`text-xs font-bold truncate ${
              user.nameGradient && user.nameGradient !== 'none'
                ? getNameGradientClass(user.nameGradient)
                : !userRole?.color
                ? isMe
                  ? 'text-blue-400'
                  : 'text-white'
                : ''
            }`}
          >
            {displayName}
          </span>
          {isOwner && (
            <span title="Sunucu Sahibi">
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            </span>
          )}
          {!isOwner && user.role === 'admin' && (
            <span title="Sistem Admini">
              <Shield className="w-3 h-3 text-red-400 shrink-0" />
            </span>
          )}
          {userRole?.permissions?.includes('priority_speaker') && (
            <span title="Öncelikli Konuşmacı (TeamSpeak)">
              <Radio className="w-3 h-3 text-amber-300 shrink-0" />
            </span>
          )}
        </div>

        {user.isScreenSharing ? (
          <div className="text-[10px] text-blue-400 flex items-center gap-1 truncate font-medium">
            <Tv className="w-3 h-3 shrink-0 animate-pulse" />
            <span>Ekran Paylaşıyor</span>
          </div>
        ) : user.activity ? (
          <div
            className={`text-[10px] flex items-center gap-1 truncate font-medium ${
              user.activity.type === 'listening'
                ? 'text-emerald-300'
                : user.activity.type === 'streaming'
                ? 'text-rose-300'
                : user.activity.type === 'custom'
                ? 'text-sky-300'
                : 'text-purple-300'
            }`}
          >
            {user.activity.emoji ? (
              <span className="shrink-0 text-[11px] leading-none">{user.activity.emoji}</span>
            ) : user.activity.type === 'listening' ? (
              <Headphones className="w-3 h-3 shrink-0 text-emerald-400" />
            ) : user.activity.type === 'streaming' ? (
              <Radio className="w-3 h-3 shrink-0 text-rose-400" />
            ) : user.activity.type === 'custom' ? (
              <Sparkles className="w-3 h-3 shrink-0 text-sky-400" />
            ) : (
              <Gamepad2 className="w-3 h-3 shrink-0 text-purple-400" />
            )}
            <span className="truncate">{user.activity.name}</span>
            {user.activity.startedAt && (
              <span className="shrink-0 text-[9px] text-white/50 font-mono">
                · {formatElapsedPlaytime(user.activity.startedAt)}
              </span>
            )}
          </div>
        ) : voiceChannelName ? (
          <div className="text-[10px] text-emerald-400 flex items-center gap-1 truncate">
            <Volume2 className="w-3 h-3 shrink-0" />
            <span className="truncate">{voiceChannelName}</span>
          </div>
        ) : user.statusMessage ? (
          <div className="text-[10px] text-white/50 truncate font-medium">
            {user.statusMessage}
          </div>
        ) : (
          <div className="text-[10px] text-white/40 truncate">
            {isOffline ? 'Çevrimdışı' : 'Çevrimiçi'}
          </div>
        )}
      </div>
    </div>
  );
});
