import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { t } from '../utils/i18n';
import { computeMemberListVirtualWindow } from '../utils/memberListVirtualizer';
import { isSameUser, isUserServerOwner } from '../utils/serverIdentity';
import { User, ServerRole } from '../types';
import { MessageSquare, Phone, User as UserIcon, ArrowRightLeft, UserX, Search, X } from 'lucide-react';
import { AvatarView } from './AvatarView';
import { UserPopoverCard } from './UserPopoverCard';
import { MemberRowItem } from './MemberRowItem';

interface MemberListProps {
  onOpenProfile: (user: User) => void;
  widthPx?: number;
}

export const MemberList: React.FC<MemberListProps> = ({ onOpenProfile, widthPx }) => {
  const { currentUser, language } = useAuth();
  const { onlineUsers, activeServer, openDirectMessage } = useChat();
  const { connectedVoiceChannelId } = useVoice();
  const { startDirectCall } = useSocial();
  const { moveVoiceUser, adminKickUser } = useWorkspace();
  const [contextMenu, setContextMenu] = useState<{ user: User; x: number; y: number } | null>(null);
  const [popoverState, setPopoverState] = useState<{
    user: User;
    x: number;
    y: number;
    role: ServerRole | null;
    isOwner: boolean;
    nickname?: string;
    voiceChannelName?: string;
  } | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(640);

  useEffect(() => {
    setScrollTop(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeServer?.id, memberSearch]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const syncHeight = () => {
      if (el.clientHeight > 0) setViewportHeight(el.clientHeight);
    };
    syncHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [contextMenu]);

  // Helper to find member's highest role & server nickname
  const getUserRoleInfo = useCallback((user: User): { role: ServerRole | null; isOwner: boolean; nickname?: string } => {
    if (!activeServer) return { role: null, isOwner: false };
    const isOwner = isUserServerOwner(user, activeServer);

    const member = activeServer.members?.find(
      (m) =>
        (user.accountId && m.userId === user.accountId) ||
        m.userId === user.id ||
        m.username.toLowerCase() === user.username.toLowerCase()
    );

    if (isOwner) {
      const ownerRole = activeServer.roles?.find((r) => r.id === 'role-owner');
      return {
        role: ownerRole || { id: 'role-owner', name: 'Sunucu Sahibi', color: '#f59e0b', position: 0, permissions: [] },
        isOwner: true,
        nickname: member?.nickname,
      };
    }

    if (!member || !member.roleIds || member.roleIds.length === 0 || !activeServer.roles) {
      return { role: null, isOwner: false, nickname: member?.nickname };
    }

    const assignedRoles = activeServer.roles
      .filter((r) => member.roleIds.includes(r.id) && !r.isDefault)
      .sort((a, b) => a.position - b.position);

    return {
      role: assignedRoles.length > 0 ? assignedRoles[0] : null,
      isOwner: false,
      nickname: member.nickname,
    };
  }, [activeServer]);

  // Group online users by highest role (memoized for large servers)
  const { activeOnlineUsers, offlineMembers, filteredRoleGroups, totalFilteredCount } = useMemo(() => {
    const roles = (activeServer?.roles || []).filter((r) => !r.isDefault).sort((a, b) => a.position - b.position);
    const isRealServer = Boolean(activeServer && activeServer.id !== 'direct-messages');
    const uniqueOnlineMap = new Map<string, User>();

    onlineUsers.forEach((u) => {
      if (u.status === 'offline') return;
      if (isRealServer && activeServer) {
        const uLower = u.username.toLowerCase();
        const isMember =
          activeServer.ownerId === u.id ||
          activeServer.ownerId?.toLowerCase() === uLower ||
          (activeServer.members || []).some((m) => m.userId === u.id || m.username.toLowerCase() === uLower);
        if (!isMember) return;
      }
      const key = u.username.toLowerCase();
      const existing = uniqueOnlineMap.get(key);
      if (!existing) {
        uniqueOnlineMap.set(key, u);
        return;
      }
      const uScore =
        (u.isScreenSharing ? 8 : 0) +
        (u.currentVoiceChannelId ? 4 : 0) +
        (u.isSpeaking ? 2 : 0) +
        (u.id === currentUser?.id ? 1 : 0);
      const existingScore =
        (existing.isScreenSharing ? 8 : 0) +
        (existing.currentVoiceChannelId ? 4 : 0) +
        (existing.isSpeaking ? 2 : 0) +
        (existing.id === currentUser?.id ? 1 : 0);
      if (uScore > existingScore) {
        uniqueOnlineMap.set(key, {
          ...u,
          activity: u.activity || existing.activity,
          statusMessage: u.statusMessage || existing.statusMessage,
        });
      } else {
        uniqueOnlineMap.set(key, {
          ...existing,
          activity: existing.activity || u.activity,
          statusMessage: existing.statusMessage || u.statusMessage,
        });
      }
    });

    const onlineArr = Array.from(uniqueOnlineMap.values());
    const onlineIdSet = new Set(onlineArr.map((u) => u.id));
    const onlineNameSet = new Set(onlineArr.map((u) => u.username.toLowerCase()));

    const seenOfflineNames = new Set<string>();
    const offlineArr: User[] = (activeServer?.members || [])
      .filter((m) => {
        const nameKey = m.username.toLowerCase();
        if (onlineIdSet.has(m.userId) || onlineNameSet.has(nameKey) || seenOfflineNames.has(nameKey)) {
          return false;
        }
        seenOfflineNames.add(nameKey);
        return true;
      })
      .map((m) => ({
        id: m.userId,
        username: m.username,
        avatar: m.avatar || '🎮',
        status: 'offline' as const,
        role: 'user' as const,
        joinedAt: m.joinedAt,
        isMuted: false,
        isDeafened: false,
        isScreenSharing: false,
        isSpeaking: false,
        currentVoiceChannelId: undefined,
      }));

    const groups: { roleName: string; roleColor: string; users: User[] }[] = [];
    const processedUserIds = new Set<string>();

    roles.forEach((role) => {
      const usersInRole: User[] = [];
      onlineArr.forEach((user) => {
        if (processedUserIds.has(user.id)) return;
        const { role: userRole } = getUserRoleInfo(user);
        if (userRole?.id === role.id) {
          usersInRole.push(user);
          processedUserIds.add(user.id);
        }
      });
      if (usersInRole.length > 0) {
        groups.push({
          roleName: role.name,
          roleColor: role.color,
          users: usersInRole,
        });
      }
    });

    const standardUsers = onlineArr.filter((u) => !processedUserIds.has(u.id));
    if (standardUsers.length > 0) {
      groups.push({
        roleName: t(language, 'onlineMembers'),
        roleColor: '#94a3b8',
        users: standardUsers,
      });
    }

    if (offlineArr.length > 0) {
      groups.push({
        roleName: t(language, 'offlineMembers'),
        roleColor: '#64748b',
        users: offlineArr,
      });
    }

    const trimmedSearch = memberSearch.trim().toLowerCase();
    const filtered = trimmedSearch
      ? groups
          .map((group) => ({
            ...group,
            users: group.users.filter(
              (u) =>
                u.username.toLowerCase().includes(trimmedSearch) ||
                (u.statusMessage && u.statusMessage.toLowerCase().includes(trimmedSearch)) ||
                (u.activity?.name && u.activity.name.toLowerCase().includes(trimmedSearch))
            ),
          }))
          .filter((group) => group.users.length > 0)
      : groups;

    const totalFiltered = filtered.reduce((acc, g) => acc + g.users.length, 0);
    return {
      activeOnlineUsers: onlineArr,
      offlineMembers: offlineArr,
      filteredRoleGroups: filtered,
      totalFilteredCount: totalFiltered,
    };
  }, [activeServer, onlineUsers, currentUser?.id, language, memberSearch, getUserRoleInfo]);

  const totalMemberCount = activeOnlineUsers.length + offlineMembers.length;

  const virtualWindow = useMemo(
    () =>
      computeMemberListVirtualWindow({
        groups: filteredRoleGroups,
        scrollTop,
        viewportHeight,
        overscan: 8,
      }),
    [filteredRoleGroups, scrollTop, viewportHeight]
  );

  const voiceChannelNameMap = useMemo(() => {
    const map = new Map<string, string>();
    activeServer?.channels.forEach((c) => {
      map.set(c.id, c.name);
    });
    return map;
  }, [activeServer?.channels]);

  const handleSelectMember = useCallback(
    (
      e: React.MouseEvent<HTMLDivElement>,
      payload: {
        user: User;
        role: ServerRole | null;
        isOwner: boolean;
        nickname?: string;
        voiceChannelName?: string;
      }
    ) => {
      e.stopPropagation();
      setContextMenu(null);
      const rect = e.currentTarget.getBoundingClientRect();
      setPopoverState({
        user: payload.user,
        x: rect.left,
        y: rect.top,
        role: payload.role,
        isOwner: payload.isOwner,
        nickname: payload.nickname,
        voiceChannelName: payload.voiceChannelName,
      });
    },
    []
  );

  const handleContextMember = useCallback((e: React.MouseEvent<HTMLDivElement>, user: User) => {
    e.preventDefault();
    e.stopPropagation();
    setPopoverState(null);
    setContextMenu({
      user,
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 230)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 240)),
    });
  }, []);

  return (
    <aside
      style={widthPx ? ({ '--member-list-w': `${widthPx}px` } as React.CSSProperties) : undefined}
      className="w-60 xl-resizable-member-col spatial-island md:rounded-[26px] flex flex-col shrink-0 select-none overflow-hidden p-4"
    >
      <div className="mb-3 pb-2.5 border-b border-white/[0.06] space-y-2 shrink-0">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/75">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>{activeOnlineUsers.length} {t(language, 'onlineMembers')}</span>
          </div>
          <span className="text-[10px] font-mono text-white/45 bg-white/[0.05] border border-white/[0.07] px-1.5 py-0.5 rounded-md">
            / {totalMemberCount}
          </span>
        </div>
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            placeholder={t(language, 'memberSearchPlaceholder')}
            aria-label={t(language, 'memberSearchPlaceholder')}
            className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.06] focus:bg-white/[0.08] border border-white/[0.08] focus:border-white/20 text-xs text-white placeholder-white/40 outline-none transition"
          />
          {memberSearch && (
            <button
              type="button"
              onClick={() => setMemberSearch('')}
              aria-label="Aramayı temizle"
              className="absolute right-2 p-0.5 rounded-md text-white/45 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {filteredRoleGroups.length === 0 ? (
        <div className="py-8 px-2 text-center text-xs text-white/45">
          &ldquo;{memberSearch.trim()}&rdquo; ile eşleşen üye yok.
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          data-testid="member-list-scroll-container"
          data-virtualized={virtualWindow.virtualized ? 'true' : 'false'}
          className="flex-1 min-h-0 overflow-y-auto pr-0.5"
        >
          <div
            style={{
              paddingTop: virtualWindow.paddingTop,
              paddingBottom: virtualWindow.paddingBottom,
            }}
          >
            {virtualWindow.visibleItems.map((item) => {
              if (item.type === 'header') {
                return (
                  <div
                    key={item.key}
                    style={{ color: item.roleColor }}
                    className="h-8 text-[11px] font-bold uppercase tracking-wider px-1 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.roleColor }}
                      />
                      <span className="truncate">{item.roleName}</span>
                    </div>
                    <span className="text-white/40 text-[10px] font-normal">{item.count}</span>
                  </div>
                );
              }

              const user = item.user;
              const isMe = isSameUser(user, currentUser);
              const { role: userRole, isOwner, nickname } = getUserRoleInfo(user);
              const voiceChannelName = user.currentVoiceChannelId
                ? voiceChannelNameMap.get(user.currentVoiceChannelId)
                : undefined;

              return (
                <div key={item.key} className="mb-0.5">
                  <MemberRowItem
                    user={user}
                    isMe={isMe}
                    userRole={userRole}
                    isOwner={isOwner}
                    nickname={nickname}
                    voiceChannelName={voiceChannelName}
                    onSelect={handleSelectMember}
                    onContext={handleContextMember}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {contextMenu &&
        createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="fixed z-[9999] w-56 rounded-2xl bg-[#13151d]/95 border border-white/15 shadow-2xl backdrop-blur-2xl p-1.5 text-xs text-white animate-fade-in"
          >
            <div className="px-2.5 py-2 border-b border-white/10 mb-1 flex items-center gap-2">
              <div className="w-6 h-6 rounded-full overflow-hidden bg-white/10 shrink-0">
                <AvatarView avatar={contextMenu.user.avatar} alt={contextMenu.user.username} fallback="👤" className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0">
                <div className="font-bold truncate">{contextMenu.user.username}</div>
                <div className="text-[10px] text-white/45 truncate">
                  {contextMenu.user.status === 'offline' ? 'Çevrimdışı' : 'Çevrimiçi'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onOpenProfile(contextMenu.user);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
            >
              <UserIcon className="w-3.5 h-3.5 text-white/70" />
              <span>Profili Görüntüle</span>
            </button>

            {!isSameUser(contextMenu.user, currentUser) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    openDirectMessage(contextMenu.user);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                  <span>Özel Mesaj Gönder</span>
                </button>

                {contextMenu.user.status !== 'offline' && (
                  <button
                    type="button"
                    onClick={() => {
                      startDirectCall(contextMenu.user);
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition text-left"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Sesli Ara</span>
                  </button>
                )}

                {(currentUser?.role === 'admin' || isUserServerOwner(currentUser, activeServer)) &&
                  contextMenu.user.status !== 'offline' &&
                  connectedVoiceChannelId &&
                  contextMenu.user.currentVoiceChannelId !== connectedVoiceChannelId && (
                    <button
                      type="button"
                      onClick={() => {
                        moveVoiceUser(contextMenu.user.id, connectedVoiceChannelId);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-indigo-500/20 text-indigo-300 transition text-left"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Bulunduğum Odaya Çek</span>
                    </button>
                  )}

                {currentUser?.role === 'admin' && contextMenu.user.status !== 'offline' && (
                  <button
                    type="button"
                    onClick={() => {
                      adminKickUser(contextMenu.user.id, 'Üye listesinden yönetici tarafından atıldı.');
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-rose-500/20 text-rose-400 transition text-left mt-0.5 border-t border-white/10 pt-2"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Sunucudan At</span>
                  </button>
                )}
              </>
            )}
          </div>,
          document.body
        )}

      {popoverState && (
        <UserPopoverCard
          user={popoverState.user}
          x={popoverState.x}
          y={popoverState.y}
          role={popoverState.role}
          isOwner={popoverState.isOwner}
          isMe={isSameUser(popoverState.user, currentUser)}
          nickname={popoverState.nickname}
          voiceChannelName={popoverState.voiceChannelName}
          onClose={() => setPopoverState(null)}
          onOpenFullProfile={onOpenProfile}
        />
      )}
    </aside>
  );
};
