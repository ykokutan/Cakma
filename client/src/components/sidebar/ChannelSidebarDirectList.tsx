import React from 'react';
import { Pencil, Phone, Plus, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { useSocial } from '../../context/SocialContext';
import { t } from '../../utils/i18n';
import { useChannelDrafts } from '../../utils/channelDrafts';
import { StatusIndicator } from '../StatusIndicator';
import { AvatarView } from '../AvatarView';

interface ChannelSidebarDirectListProps {
  onOpenCreateGroupDm: () => void;
}

export const ChannelSidebarDirectList: React.FC<ChannelSidebarDirectListProps> = ({
  onOpenCreateGroupDm,
}) => {
  const { currentUser, language } = useAuth();
  const {
    onlineUsers,
    activeDMUser,
    groupDms,
    activeGroupDm,
    openGroupDm,
    openDirectMessage,
    closeDirectMessage,
    unreadCounts,
  } = useChat();
  const { joinGroupDmVoice } = useVoice();
  const { startDirectCall, incomingFriendRequests, friends, unreadDMByUser } = useSocial();
  const drafts = useChannelDrafts();

  return (
    <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
      {/* Friends Dashboard Tab Button */}
      <button
        onClick={() => closeDirectMessage()}
        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
          !activeDMUser && !activeGroupDm
            ? 'bg-gradient-to-r from-indigo-500/30 via-blue-500/20 to-transparent text-white border border-indigo-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_16px_rgba(59,130,246,0.18)]'
            : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Users className="w-4 h-4" />
          <span>Arkadaşlar</span>
        </div>
        {incomingFriendRequests.length > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-bold">
            {incomingFriendRequests.length}
          </span>
        )}
      </button>

      {/* Group DMs Section */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-2 pt-1 text-[11px] font-semibold text-white/40 uppercase tracking-wider">
          <span>{t(language, 'groupDms')}</span>
          <button
            type="button"
            onClick={onOpenCreateGroupDm}
            className="w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
            title={t(language, 'newGroupDm')}
            aria-label={t(language, 'newGroupDm')}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {groupDms.length === 0 ? (
          <button
            type="button"
            onClick={onOpenCreateGroupDm}
            className="w-full px-3 py-2 rounded-xl border border-dashed border-white/10 hover:border-indigo-400/35 text-[11px] text-white/45 hover:text-indigo-200 transition text-left flex items-center gap-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(language, 'newGroupDm')}</span>
          </button>
        ) : (
          groupDms.map((group) => {
            const isSelected = activeGroupDm?.id === group.id;
            const gUnread = !isSelected ? unreadCounts[group.id] || 0 : 0;
            const voiceRoomId = group.voiceChannelId || `voice-${group.id}`;
            const voiceCount = onlineUsers.filter((u) => u.currentVoiceChannelId === voiceRoomId).length;
            return (
              <div
                key={group.id}
                onClick={() => openGroupDm(group.id)}
                className={`group w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-500/20 text-white border border-indigo-400/40'
                    : 'text-white/75 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-400/25 flex items-center justify-center text-sm shrink-0">
                    {group.icon || '👥'}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-white">{group.name}</div>
                    <div className="truncate text-[10px] text-white/45">
                      {group.members.length} {t(language, 'membersCount')}
                      {voiceCount > 0 ? ` · 🔊 ${voiceCount}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {gUnread > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-bold">
                      {gUnread > 9 ? '9+' : gUnread}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      joinGroupDmVoice(group);
                    }}
                    className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg hover:bg-white/20 text-emerald-400 flex items-center justify-center transition"
                    title={t(language, 'groupVoiceCall')}
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between px-2 pt-1 text-[11px] font-semibold text-white/40 uppercase tracking-wider">
        <span>{t(language, 'directMessages')}</span>
      </div>

      <div className="space-y-1">
        {onlineUsers
          .filter((u) => {
            if (u.id === currentUser?.id) return false;
            if (currentUser?.username && u.username.toLowerCase() === currentUser.username.toLowerCase()) return false;
            return true;
          })
          .filter(
            (u, idx, arr) => arr.findIndex((other) => other.username.toLowerCase() === u.username.toLowerCase()) === idx
          )
          .map((user) => {
            const isSelected = activeDMUser?.id === user.id;
            const dmUnread = unreadDMByUser[user.username.toLowerCase()] || 0;
            return (
              <div
                key={user.id}
                onClick={() => openDirectMessage(user)}
                className={`group w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-500/20 text-white border border-blue-500/40'
                    : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm overflow-hidden">
                      <AvatarView avatar={user.avatar} alt={user.username} fallback="👤" className="w-full h-full object-cover" />
                    </div>
                    <StatusIndicator
                      status={user.status}
                      size="sm"
                      className="absolute -bottom-0.5 -right-0.5 ring-2 ring-[#0b0d14]"
                    />
                  </div>
                  <div className="truncate">
                    <div className="truncate font-semibold text-white">{user.username}</div>
                    <div className="truncate text-[10px] text-white/40">
                      {user.statusMessage || (user.role === 'admin' ? '🛡️ Yönetici' : 'Çevrimiçi')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {Boolean(drafts[`dm:${user.username.toLowerCase()}`]) && (
                    <span title="Kaydedilmiş taslak" className="text-amber-300/85">
                      <Pencil className="w-3 h-3" />
                    </span>
                  )}
                  {dmUnread > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-bold">
                      {dmUnread > 9 ? '9+' : dmUnread}
                    </span>
                  )}
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startDirectCall(user);
                      }}
                      className="w-7 h-7 rounded-lg hover:bg-white/20 text-emerald-400 flex items-center justify-center transition"
                      title="Sesli Ara"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

        {friends
          .filter((f) => {
            const fname = f.username.toLowerCase();
            if (currentUser?.username && fname === currentUser.username.toLowerCase()) return false;
            return !onlineUsers.some((u) => u.username.toLowerCase() === fname);
          })
          .map((friend) => {
            const offlineUser = {
              id: friend.username,
              username: friend.username,
              avatar: friend.avatar || '👤',
              status: 'offline' as const,
              isMuted: false,
              isDeafened: false,
              isSpeaking: false,
              role: 'user' as const,
              e2eePublicKey: friend.e2eePublicKey,
            };
            const isSelected = activeDMUser?.username.toLowerCase() === friend.username.toLowerCase();
            const dmUnread = unreadDMByUser[friend.username.toLowerCase()] || 0;
            return (
              <div
                key={`offline-${friend.username}`}
                onClick={() => openDirectMessage(offlineUser)}
                className={`group w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-500/20 text-white border border-blue-500/40'
                    : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm overflow-hidden opacity-75">
                      <AvatarView avatar={friend.avatar} alt={friend.username} fallback="👤" className="w-full h-full object-cover" />
                    </div>
                    <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-black bg-white/25" />
                  </div>
                  <div className="truncate">
                    <div className="truncate font-semibold text-white/80">{friend.username}</div>
                    <div className="truncate text-[10px] text-white/35">Çevrimdışı (Arkadaş)</div>
                  </div>
                </div>
                {dmUnread > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-bold shrink-0">
                    {dmUnread > 9 ? '9+' : dmUnread}
                  </span>
                )}
              </div>
            );
          })}

        {onlineUsers.filter((u) => u.id !== currentUser?.id).length === 0 && friends.length === 0 && (
          <div className="text-center py-8 text-white/30 text-xs">Şu anda çevrim içi başka kullanıcı yok.</div>
        )}
      </div>
    </div>
  );
};
