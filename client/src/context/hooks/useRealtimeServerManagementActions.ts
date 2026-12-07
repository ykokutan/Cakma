import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  DiscoverableServerSummary,
  Message,
  Server,
  ServerCategory,
  ServerInvite,
  ServerMember,
  ServerPermission,
  ServerRole,
  User,
} from '../../types';
import { isUserServerOwner } from '../../utils/serverIdentity';
import { applyAudioBitrate } from '../../utils/voiceSoundAndBitrate';

interface UseRealtimeServerManagementActionsParams {
  socket: Socket | null;
  currentUser: User | null;
  activeServer: Server | null;
  serversRef: MutableRefObject<Server[]>;
  peerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  setServers: Dispatch<SetStateAction<Server[]>>;
  setMessagesMap: Dispatch<SetStateAction<Record<string, Message[]>>>;
  setHasMoreMessages: Dispatch<SetStateAction<Record<string, boolean>>>;
  setActiveDMUser: Dispatch<SetStateAction<User | null>>;
  setActiveServerId: Dispatch<SetStateAction<string>>;
  setActiveChannelId: Dispatch<SetStateAction<string>>;
}

export function useRealtimeServerManagementActions({
  socket,
  currentUser,
  activeServer,
  serversRef,
  peerConnectionsRef,
  setServers,
  setMessagesMap,
  setHasMoreMessages,
  setActiveDMUser,
  setActiveServerId,
  setActiveChannelId,
}: UseRealtimeServerManagementActionsParams) {
  const createServer = (
    name: string,
    icon?: string,
    template?: 'empty' | 'gaming' | 'friends' | 'work' | 'community' | 'study',
    options?: {
      isPublic?: boolean;
      category?: ServerCategory;
      description?: string;
      bannerGradient?: string;
      tags?: string[];
    }
  ) => {
    if (!socket || !name.trim()) return;
    socket.emit('create_server', {
      name: name.trim(),
      icon,
      template,
      isPublic: options?.isPublic,
      category: options?.category,
      description: options?.description,
      bannerGradient: options?.bannerGradient,
      tags: options?.tags,
    });
  };

  const fetchDiscoverableServers = useCallback(() => {
    return new Promise<DiscoverableServerSummary[]>((resolve) => {
      if (!socket) {
        resolve([]);
        return;
      }
      const handler = (list: DiscoverableServerSummary[]) => {
        socket.off('discoverable_servers_list', handler);
        resolve(Array.isArray(list) ? list : []);
      };
      socket.on('discoverable_servers_list', handler);
      socket.emit('get_discoverable_servers');
      setTimeout(() => {
        socket.off('discoverable_servers_list', handler);
        resolve([]);
      }, 4000);
    });
  }, [socket]);

  const joinPublicServer = useCallback(
    (serverId: string) => {
      return new Promise<{ success: boolean; server?: Server; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        const handler = (res: {
          success: boolean;
          server?: Server;
          messages?: Record<string, Message[]>;
          hasMoreMessages?: Record<string, boolean>;
          error?: string;
        }) => {
          socket.off('join_public_server_response', handler);
          if (res.success && res.server) {
            const joinedSrv = res.server;
            setServers((prev) => {
              const exists = prev.some((s) => s.id === joinedSrv.id);
              const next = exists ? prev.map((s) => (s.id === joinedSrv.id ? joinedSrv : s)) : [...prev, joinedSrv];
              serversRef.current = next;
              return next;
            });
            if (res.messages) {
              setMessagesMap((prev) => ({ ...prev, ...res.messages }));
            }
            if (res.hasMoreMessages) {
              setHasMoreMessages((prev) => ({ ...prev, ...res.hasMoreMessages }));
            }
          }
          resolve({ success: res.success, server: res.server, error: res.error });
        };
        socket.on('join_public_server_response', handler);
        socket.emit('join_public_server', { serverId });
        setTimeout(() => {
          socket.off('join_public_server_response', handler);
          resolve({ success: false, error: 'İstek zaman aşımına uğradı.' });
        }, 6000);
      });
    },
    [socket, setServers, serversRef, setMessagesMap, setHasMoreMessages]
  );

  const leaveServer = useCallback(
    (serverId: string) => {
      return new Promise<{ success: boolean; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        const handler = (res: { success: boolean; serverId?: string; error?: string }) => {
          socket.off('leave_server_response', handler);
          resolve({ success: Boolean(res?.success), error: res?.error });
        };
        socket.on('leave_server_response', handler);
        socket.emit('leave_server', { serverId });
        setTimeout(() => {
          socket.off('leave_server_response', handler);
          resolve({ success: false, error: 'İstek zaman aşımına uğradı.' });
        }, 6000);
      });
    },
    [socket]
  );

  const createChannel = (
    name: string,
    type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban',
    options?: {
      categoryId?: string | null;
      isLocked?: boolean;
      password?: string;
      topic?: string;
      bitrateKbps?: number;
      userLimit?: number;
      isTempCreatorChannel?: boolean;
      collabMode?: 'members' | 'admins_only';
    }
  ) => {
    if (!socket || !activeServer || !name.trim()) return;
    socket.emit('create_channel', {
      serverId: activeServer.id,
      name: name.trim(),
      type,
      categoryId: options?.categoryId ?? undefined,
      isLocked: options?.isLocked,
      password: options?.password,
      topic: options?.topic,
      bitrateKbps: options?.bitrateKbps,
      userLimit: options?.userLimit,
      isTempCreatorChannel: options?.isTempCreatorChannel,
      collabMode: options?.collabMode,
    });
  };

  const createCategory = useCallback(
    (serverId: string, name: string) => {
      if (!socket || !serverId || !name.trim()) return;
      socket.emit('create_category', { serverId, name: name.trim() });
    },
    [socket]
  );

  const renameCategory = useCallback(
    (serverId: string, categoryId: string, name: string) => {
      if (!socket || !serverId || !categoryId || !name.trim()) return;
      socket.emit('rename_category', { serverId, categoryId, name: name.trim() });
    },
    [socket]
  );

  const deleteCategory = useCallback(
    (serverId: string, categoryId: string) => {
      if (!socket || !serverId || !categoryId) return;
      socket.emit('delete_category', { serverId, categoryId });
    },
    [socket]
  );

  const reorderChannel = useCallback(
    (serverId: string, channelId: string, direction: 'up' | 'down') => {
      socket?.emit('reorder_channels', { serverId, channelId, direction });
    },
    [socket]
  );

  const reorderChannelsBatch = useCallback(
    (
      serverId: string,
      updates: Array<{ channelId: string; categoryId?: string | null; position: number }>,
      categoryOrder?: string[]
    ) => {
      if (!socket || !serverId || !Array.isArray(updates)) return;
      socket.emit('reorder_channels', { serverId, updates, categoryOrder });
    },
    [socket]
  );

  const updateChannelSettings = useCallback(
    (serverId: string, channelId: string, patch: { bitrateKbps?: number; userLimit?: number; topic?: string }) => {
      if (!socket || !serverId || !channelId) return;
      socket.emit('update_channel_settings', { serverId, channelId, ...patch });
    },
    [socket]
  );

  const fetchServerAnalytics = useCallback(
    (serverId: string) => {
      socket?.emit('get_server_analytics', { serverId });
    },
    [socket]
  );

  const updateChannelNotice = useCallback(
    (serverId: string, channelId: string, notice?: string | null, topic?: string) => {
      socket?.emit('update_channel_notice', { serverId, channelId, notice, topic });
    },
    [socket]
  );

  const updateProfile = (username: string, avatar: string) => {
    socket?.emit('update_user_state', { username, avatar });
  };

  const addServerEmoji = useCallback(
    (serverId: string, name: string, url: string) => {
      socket?.emit('add_server_emoji', { serverId, name, url });
    },
    [socket]
  );

  const deleteServerEmoji = useCallback(
    (serverId: string, emojiId: string) => {
      socket?.emit('delete_server_emoji', { serverId, emojiId });
    },
    [socket]
  );

  const updateServerSettings = useCallback(
    (data: {
      serverId: string;
      name?: string;
      icon?: string;
      bannerGradient?: string;
      bannerImage?: string;
      description?: string;
      afkChannelId?: string | null;
      afkTimeoutMinutes?: number;
      bitrateKbps?: number;
      voiceRegion?: string;
      sfuMode?: 'auto' | 'p2p' | 'sfu';
      systemChannelId?: string | null;
      verificationLevel?: 'none' | 'low' | 'medium' | 'high';
      defaultNotification?: 'all' | 'mentions';
      autoModEnabled?: boolean;
      vanityCode?: string;
      welcomeChannelId?: string | null;
      welcomeMessage?: string;
      welcomeEnabled?: boolean;
      autoRoleId?: string | null;
      isPublic?: boolean;
      category?: ServerCategory;
      tags?: string[];
    }) => {
      socket?.emit('update_server_settings', data);
      if (data.bitrateKbps) {
        peerConnectionsRef.current.forEach((pc) => {
          applyAudioBitrate(pc, data.bitrateKbps!);
        });
      }
    },
    [socket, peerConnectionsRef]
  );

  const restoreServerBackup = useCallback(
    (serverId: string, backupData: Record<string, unknown>) => {
      socket?.emit('restore_server_backup', { serverId, backupData });
    },
    [socket]
  );

  const createServerRole = useCallback(
    (data: { serverId: string; name: string; color: string; icon?: string; permissions: ServerPermission[] }) => {
      socket?.emit('create_server_role', data);
    },
    [socket]
  );

  const updateServerRole = useCallback(
    (data: {
      serverId: string;
      roleId: string;
      name: string;
      color: string;
      icon?: string;
      permissions: ServerPermission[];
      position?: number;
    }) => {
      socket?.emit('update_server_role', data);
    },
    [socket]
  );

  const deleteServerRole = useCallback(
    (serverId: string, roleId: string) => {
      socket?.emit('delete_server_role', { serverId, roleId });
    },
    [socket]
  );

  const toggleMemberRole = useCallback(
    (serverId: string, targetUserId: string, roleId: string) => {
      socket?.emit('toggle_member_role', { serverId, targetUserId, roleId });
    },
    [socket]
  );

  const updateServerNickname = useCallback(
    (serverId: string, nickname: string, targetUsername?: string) => {
      socket?.emit('update_server_nickname', { serverId, nickname, targetUsername });
    },
    [socket]
  );

  const kickServerMember = useCallback(
    (serverId: string, targetUserId: string) => {
      socket?.emit('kick_server_member', { serverId, targetUserId });
    },
    [socket]
  );

  const deleteServer = useCallback(
    (serverId: string) => {
      socket?.emit('delete_server', { serverId });
    },
    [socket]
  );

  const hasServerPermission = useCallback(
    (permission: ServerPermission): boolean => {
      if (!currentUser || !activeServer) return false;
      if (isUserServerOwner(currentUser, activeServer) || currentUser.role === 'admin') return true;
      const unameLower = currentUser.username.toLowerCase();
      const member = activeServer.members?.find(
        (m) =>
          (currentUser.accountId && m.userId === currentUser.accountId) ||
          m.userId === currentUser.id ||
          m.username.toLowerCase() === unameLower
      );
      if (!member) return false;
      if (member.isOwner) return true;

      for (const rId of member.roleIds) {
        const role = activeServer.roles?.find((r) => r.id === rId);
        if (role && role.permissions.includes(permission)) return true;
      }
      const defaultRole = activeServer.roles?.find((r) => r.isDefault);
      if (defaultRole && defaultRole.permissions.includes(permission)) return true;
      return false;
    },
    [currentUser, activeServer]
  );

  const getServerMemberHighestRole = useCallback((member: ServerMember, server: Server): ServerRole | null => {
    if (!server.roles || !member.roleIds || member.roleIds.length === 0) return null;
    const userRoles = server.roles
      .filter((r) => member.roleIds.includes(r.id) && !r.isDefault)
      .sort((a, b) => a.position - b.position);
    return userRoles.length > 0 ? userRoles[0] : null;
  }, []);

  const blockUser = useCallback((targetUsername: string) => {
    socket?.emit('block_user', { targetUsername });
  }, [socket]);

  const unblockUser = useCallback((targetUsername: string) => {
    socket?.emit('unblock_user', { targetUsername });
  }, [socket]);

  const timeoutMember = useCallback(
    (serverId: string, targetUsername: string, durationMinutes: number) => {
      socket?.emit('timeout_server_member', { serverId, targetUsername, durationMinutes });
    },
    [socket]
  );

  const createServerInvite = useCallback(
    (serverId: string, maxUses?: number, expireMinutes?: number) => {
      return new Promise<ServerInvite | null>((resolve) => {
        if (!socket) {
          resolve(null);
          return;
        }
        const handler = (invite: ServerInvite) => {
          if (invite.serverId === serverId) {
            socket.off('server_invite_created', handler);
            resolve(invite);
          }
        };
        socket.on('server_invite_created', handler);
        socket.emit('create_server_invite', { serverId, maxUses, expireMinutes });
        setTimeout(() => {
          socket.off('server_invite_created', handler);
          resolve(null);
        }, 8000);
      });
    },
    [socket]
  );

  const previewServerInvite = useCallback(
    (code: string) => {
      return new Promise<{
        success: boolean;
        server?: {
          id: string;
          name: string;
          icon: string;
          bannerGradient?: string;
          bannerImage?: string;
          description?: string;
          memberCount: number;
        };
        error?: string;
      }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        interface InvitePreviewResponse {
          success: boolean;
          preview?: {
            serverId: string;
            serverName: string;
            icon: string;
            memberCount: number;
          };
          error?: string;
        }
        const handler = (res: InvitePreviewResponse) => {
          socket.off('preview_invite_response', handler);
          resolve(res);
        };
        socket.on('preview_invite_response', handler);
        socket.emit('preview_server_invite', { code });
        setTimeout(() => {
          socket.off('preview_invite_response', handler);
          resolve({ success: false, error: 'Önizleme zaman aşımına uğradı.' });
        }, 6000);
      });
    },
    [socket]
  );

  const joinServerByInvite = useCallback(
    (code: string) => {
      return new Promise<{ success: boolean; serverId?: string; serverName?: string; error?: string }>((resolve) => {
        if (!socket) {
          resolve({ success: false, error: 'Sunucuya bağlı değilsiniz.' });
          return;
        }
        const handler = (res: {
          success: boolean;
          serverId?: string;
          serverName?: string;
          server?: Server;
          messages?: Record<string, Message[]>;
          hasMoreMessages?: Record<string, boolean>;
          error?: string;
        }) => {
          socket.off('join_invite_response', handler);
          if (res.success && res.serverId) {
            if (res.server) {
              const joinedSrv = res.server;
              setServers((prev) => {
                const exists = prev.some((s) => s.id === joinedSrv.id);
                const next = exists ? prev.map((s) => (s.id === joinedSrv.id ? joinedSrv : s)) : [...prev, joinedSrv];
                serversRef.current = next;
                return next;
              });
            }
            if (res.messages) {
              setMessagesMap((prev) => ({ ...prev, ...res.messages }));
            }
            if (res.hasMoreMessages) {
              setHasMoreMessages((prev) => ({ ...prev, ...res.hasMoreMessages }));
            }
            setActiveDMUser(null);
            setActiveServerId(res.serverId);
            const targetSrv = res.server || serversRef.current.find((s) => s.id === res.serverId);
            const firstText = targetSrv?.channels.find((c) => c.type === 'text');
            if (firstText) setActiveChannelId(firstText.id);
          }
          resolve(res);
        };
        socket.on('join_invite_response', handler);
        socket.emit('join_server_by_invite', { code });
        setTimeout(() => {
          socket.off('join_invite_response', handler);
          resolve({ success: false, error: 'İstek zaman aşımına uğradı.' });
        }, 8000);
      });
    },
    [socket, setServers, serversRef, setMessagesMap, setHasMoreMessages, setActiveDMUser, setActiveServerId, setActiveChannelId]
  );

  return {
    createServer,
    fetchDiscoverableServers,
    joinPublicServer,
    leaveServer,
    createChannel,
    createCategory,
    renameCategory,
    deleteCategory,
    reorderChannel,
    reorderChannelsBatch,
    updateChannelSettings,
    fetchServerAnalytics,
    updateChannelNotice,
    updateProfile,
    addServerEmoji,
    deleteServerEmoji,
    updateServerSettings,
    restoreServerBackup,
    createServerRole,
    updateServerRole,
    deleteServerRole,
    toggleMemberRole,
    updateServerNickname,
    kickServerMember,
    deleteServer,
    hasServerPermission,
    getServerMemberHighestRole,
    blockUser,
    unblockUser,
    timeoutMember,
    createServerInvite,
    previewServerInvite,
    joinServerByInvite,
  };
}
