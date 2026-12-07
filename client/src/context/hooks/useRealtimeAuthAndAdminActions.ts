import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import type { AdminTier, DedicatedServerInfo, IssuedLicense, StoreSettings, User } from '../../types';
import type { AdminDashboardData, AdminSystemConfigInput } from '../types/common';
import { authFetch, isNativeAppRuntime } from '../../utils/authFetch';
import { clearAllTypingUsers, setDirectCallQualitySnapshot } from '../PresenceStore';

interface UseRealtimeAuthAndAdminActionsParams {
  socket: Socket | null;
  currentUser: User | null;
  currentServerHost: string;
  setCurrentUser: Dispatch<SetStateAction<User | null>>;
  setIsAuthenticated: Dispatch<SetStateAction<boolean>>;
  setCurrentServerHost: Dispatch<SetStateAction<string>>;
  setAdminData: Dispatch<SetStateAction<AdminDashboardData | null>>;
  setStoreSettings: Dispatch<SetStateAction<StoreSettings | null>>;
  setMyLicenses: Dispatch<SetStateAction<IssuedLicense[]>>;
  setGeneratedLicense: Dispatch<SetStateAction<IssuedLicense | null>>;
  setSystemAnnouncement: Dispatch<SetStateAction<{ sender: string; message: string; timestamp: string } | null>>;
  cleanupWebRTC: () => void;
}

export function useRealtimeAuthAndAdminActions({
  socket,
  currentUser,
  currentServerHost,
  setCurrentUser,
  setIsAuthenticated,
  setCurrentServerHost,
  setAdminData,
  setStoreSettings,
  setMyLicenses,
  setGeneratedLicense,
  setSystemAnnouncement,
  cleanupWebRTC,
}: UseRealtimeAuthAndAdminActionsParams) {
  const login = (
    usernameOrEmail: string,
    password: string
  ): Promise<{ success: boolean; requires2fa?: boolean; pending2faToken?: string; error?: string }> => {
    return new Promise((resolve) => {
      if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });

      let answered = false;
      const timer = setTimeout(() => {
        if (!answered) {
          answered = true;
          resolve({
            success: false,
            error: 'Sunucu yanıt vermedi (Zaman aşımı). Lütfen sunucunun açık olduğundan emin olun.',
          });
        }
      }, 5000);

      socket.emit('auth_login', { usernameOrEmail, password });
      socket.once(
        'auth_response',
        (res: {
          success: boolean;
          user?: User;
          token?: string;
          mediaToken?: string;
          requires2fa?: boolean;
          pending2faToken?: string;
          error?: string;
        }) => {
          if (answered) return;
          answered = true;
          clearTimeout(timer);
          if (res.success && res.user) {
            localStorage.setItem(
              'dc_clone_auth',
              JSON.stringify({
                token: res.token,
                mediaToken: res.mediaToken,
                username: res.user.username,
                avatar: res.user.avatar,
              })
            );
            setCurrentUser(res.user);
            setIsAuthenticated(true);
            resolve({ success: true });
          } else if (res.requires2fa && res.pending2faToken) {
            resolve({ success: false, requires2fa: true, pending2faToken: res.pending2faToken });
          } else {
            resolve({ success: false, error: res.error || 'Giriş başarısız oldu.' });
          }
        }
      );
    });
  };

  const verify2faLogin = (pending2faToken: string, code: string): Promise<{ success: boolean; error?: string }> => {
    return new Promise((resolve) => {
      if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });

      let answered = false;
      const timer = setTimeout(() => {
        if (!answered) {
          answered = true;
          resolve({ success: false, error: 'Sunucu yanıt vermedi (Zaman aşımı).' });
        }
      }, 5000);

      socket.emit('auth_2fa_verify', { pending2faToken, code });
      socket.once(
        'auth_response',
        (res: { success: boolean; user?: User; token?: string; mediaToken?: string; error?: string }) => {
          if (answered) return;
          answered = true;
          clearTimeout(timer);
          if (res.success && res.user) {
            localStorage.setItem(
              'dc_clone_auth',
              JSON.stringify({
                token: res.token,
                mediaToken: res.mediaToken,
                username: res.user.username,
                avatar: res.user.avatar,
              })
            );
            setCurrentUser(res.user);
            setIsAuthenticated(true);
            resolve({ success: true });
          } else {
            resolve({ success: false, error: res.error || '2FA doğrulama başarısız oldu.' });
          }
        }
      );
    });
  };

  const loginWithSessionToken = useCallback(
    (token: string, mediaToken?: string): Promise<{ success: boolean; error?: string }> => {
      return new Promise((resolve) => {
        if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });
        let answered = false;
        const timer = setTimeout(() => {
          if (!answered) {
            answered = true;
            resolve({ success: false, error: 'Passkey oturum doğrulaması zaman aşımına uğradı.' });
          }
        }, 5000);

        socket.emit('auth_token_login', { token });
        socket.once(
          'auth_response',
          (res: { success: boolean; user?: User; token?: string; mediaToken?: string; error?: string }) => {
            if (answered) return;
            answered = true;
            clearTimeout(timer);
            if (res.success && res.user) {
              localStorage.setItem(
                'dc_clone_auth',
                JSON.stringify({
                  token: res.token || token,
                  mediaToken: res.mediaToken || mediaToken,
                  username: res.user.username,
                  avatar: res.user.avatar,
                })
              );
              setCurrentUser(res.user);
              setIsAuthenticated(true);
              resolve({ success: true });
            } else {
              resolve({ success: false, error: res.error || 'Passkey oturum doğrulaması başarısız oldu.' });
            }
          }
        );
      });
    },
    [socket, setCurrentUser, setIsAuthenticated]
  );

  const requestRegisterChallenge = useCallback((): Promise<{
    token: string;
    question: string;
    inviteOnly: boolean;
    requireStrongPasswords: boolean;
    requireEmailVerification: boolean;
  } | null> => {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) return resolve(null);
      let done = false;
      const onChallenge = (payload: {
        token: string;
        question: string;
        inviteOnly: boolean;
        requireStrongPasswords: boolean;
        requireEmailVerification: boolean;
      }) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(payload);
      };
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          socket.off('register_challenge', onChallenge);
          resolve(null);
        }
      }, 5000);
      socket.once('register_challenge', onChallenge);
      socket.emit('get_register_challenge');
    });
  }, [socket]);

  const sendRegisterEmailCode = useCallback(
    (email: string): Promise<{ success: boolean; message?: string; error?: string }> => {
      return new Promise((resolve) => {
        if (!socket || !socket.connected) {
          return resolve({
            success: false,
            error: 'Sunucu bağlantısı henüz kurulmadı, lütfen birkaç saniye sonra tekrar deneyin.',
          });
        }
        let done = false;
        const onResult = (res: { success: boolean; message?: string; error?: string }) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(res);
        };
        const timer = setTimeout(() => {
          if (!done) {
            done = true;
            socket.off('register_email_code_result', onResult);
            resolve({
              success: false,
              error: 'Doğrulama maili isteği zaman aşımına uğradı (20 sn). Lütfen tekrar deneyin.',
            });
          }
        }, 20000);
        socket.once('register_email_code_result', onResult);
        socket.emit('send_register_email_code', { email });
      });
    },
    [socket]
  );

  const register = (data: {
    username: string;
    email: string;
    password: string;
    avatar: string;
    inviteCode?: string;
    emailCode?: string;
    challengeToken?: string;
    challengeAnswer?: string;
    honeypot?: string;
    acceptedTerms?: boolean;
    acceptedTermsVersion?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    return new Promise((resolve) => {
      if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });

      let answered = false;
      const timer = setTimeout(() => {
        if (!answered) {
          answered = true;
          resolve({
            success: false,
            error: 'Sunucu yanıt vermedi (Zaman aşımı). Lütfen sunucunun açık olduğundan emin olun.',
          });
        }
      }, 5000);

      socket.emit('auth_register', data);
      socket.once(
        'auth_response',
        (res: { success: boolean; user?: User; token?: string; mediaToken?: string; error?: string }) => {
          if (answered) return;
          answered = true;
          clearTimeout(timer);
          if (res.success && res.user) {
            localStorage.setItem(
              'dc_clone_auth',
              JSON.stringify({
                token: res.token,
                mediaToken: res.mediaToken,
                username: res.user.username,
                avatar: res.user.avatar,
              })
            );
            setCurrentUser(res.user);
            setIsAuthenticated(true);
            resolve({ success: true });
          } else {
            resolve({ success: false, error: res.error || 'Kayıt başarısız oldu.' });
          }
        }
      );
    });
  };

  const logout = () => {
    void authFetch(currentServerHost, '/api/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('dc_clone_auth');
    socket?.emit('auth_logout');
    clearAllTypingUsers();
    setDirectCallQualitySnapshot(null);
    setIsAuthenticated(false);
    setCurrentUser(null);
    cleanupWebRTC();
  };

  const fetchAdminData = useCallback(async () => {
    socket?.emit('admin_request_data');

    try {
      const [resDed, resLic, resStore] = await Promise.all([
        authFetch(currentServerHost, '/api/dedicated/list').catch(() => null),
        authFetch(currentServerHost, '/api/master/licenses').catch(() => null),
        authFetch(currentServerHost, '/api/master/store-settings').catch(() => null),
      ]);

      if (resStore && resStore.ok) {
        const storeJson = await resStore.json();
        setStoreSettings(storeJson);
      }

      let extraLicenses: IssuedLicense[] = [];
      if (resLic && resLic.ok) {
        const licJson = await resLic.json();
        if (licJson.licenses) {
          extraLicenses = licJson.licenses;
        }
      }

      if (resDed && resDed.ok) {
        const json = (await resDed.json()) as { servers?: DedicatedServerInfo[]; total?: number };
        if (json.servers) {
          setAdminData((prev) => {
            if (!prev) {
              return {
                stats: {
                  uptime: 0,
                  memoryMB: 0,
                  totalRegisteredUsers: 0,
                  activeSocketsCount: 0,
                  activeVoiceRoomsCount: 0,
                  totalMessagesCount: 0,
                  totalDedicatedServersCount: json.total,
                },
                registeredUsers: [],
                servers: [],
                auditLogs: [],
                dedicatedServers: json.servers,
                issuedLicenses: extraLicenses,
              };
            }
            return {
              ...prev,
              dedicatedServers: json.servers,
              issuedLicenses:
                prev.issuedLicenses && prev.issuedLicenses.length > 0 ? prev.issuedLicenses : extraLicenses,
              stats: {
                ...prev.stats,
                totalDedicatedServersCount: json.total,
              },
            };
          });
        }
      }
    } catch {}
  }, [socket, currentServerHost, setAdminData, setStoreSettings]);

  const adminChangeRole = (targetUsername: string, newRole: 'admin' | 'user') => {
    socket?.emit('admin_change_role', { targetUsername, newRole });
  };
  const adminSetAdminTier = (targetUsername: string, adminTier: AdminTier) => {
    socket?.emit('admin_set_admin_tier', { targetUsername, adminTier });
  };
  const adminKickUser = (targetSocketId: string, reason?: string) => {
    socket?.emit('admin_kick_user', { targetSocketId, reason });
  };
  const adminDeleteChannel = (serverId: string, channelId: string) => {
    socket?.emit('admin_delete_channel', { serverId, channelId });
  };
  const adminBroadcastAnnouncement = (
    message: string,
    options?: { target?: 'all' | 'admins' | 'server'; serverId?: string; pinBanner?: boolean }
  ) => {
    socket?.emit('admin_broadcast_announcement', { message, ...options });
  };
  const adminClearPinnedBanner = () => {
    socket?.emit('admin_clear_pinned_banner');
  };
  const adminCreateRegInvite = (maxUses = 1, expiresHours = 24) => {
    socket?.emit('admin_create_reg_invite', { maxUses, expiresHours });
  };
  const adminDeleteRegInvite = (code: string) => {
    socket?.emit('admin_delete_reg_invite', { code });
  };

  const adminTestSmtp = (
    toEmail?: string,
    smtpConfig?: {
      smtpHost?: string;
      smtpPort?: number;
      smtpSecure?: boolean;
      smtpUser?: string;
      smtpPass?: string;
      smtpFrom?: string;
      mailRelayUrl?: string;
      mailRelaySecret?: string;
    }
  ): Promise<{ ok: boolean; message: string }> => {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) {
        return resolve({ ok: false, message: 'Sunucuya bağlı değil.' });
      }
      let done = false;
      const onResult = (res: { ok: boolean; message: string }) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(res);
      };
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          socket.off('admin_smtp_test_result', onResult);
          resolve({
            ok: false,
            message: 'SMTP/Relay sunucusu yanıt vermedi (20 sn zaman aşımı). Port/SSL/Relay ayarını kontrol edin.',
          });
        }
      }, 20000);
      socket.once('admin_smtp_test_result', onResult);
      socket.emit('admin_test_smtp', { toEmail, smtpConfig });
    });
  };

  const generateDedicatedLicense = (data: {
    licensee: string;
    maxSlots: number;
    expireDays: number;
    tier: 'Starter' | 'Pro' | 'Enterprise';
    assignedUsername?: string;
  }) => {
    socket?.emit('admin_generate_license', data);
  };
  const adminRevokeLicense = (licenseId: string, reason?: string) => {
    socket?.emit('admin_revoke_license', { licenseId, reason });
  };
  const adminActivateLicense = (licenseId: string) => {
    socket?.emit('admin_activate_license', { licenseId });
  };
  const adminExtendLicense = (licenseId: string, addDays: number) => {
    socket?.emit('admin_extend_license', { licenseId, addDays });
  };
  const adminUpdateStoreSettings = (settings: StoreSettings) => {
    socket?.emit('admin_update_store_settings', settings);
  };
  const adminUpdateSystemConfig = (cfg: AdminSystemConfigInput) => {
    socket?.emit('admin_update_system_config', cfg);
    setTimeout(() => fetchAdminData(), 200);
  };
  const adminClearConnectionLogs = () => socket?.emit('admin_clear_connection_logs');
  const adminUpdateWallet = (targetUsername: string, amount: number, mode: 'set' | 'add' = 'set') => {
    socket?.emit('admin_update_wallet', { targetUsername, amount, mode });
  };
  const adminBanUser = (targetUsername: string, reason?: string, durationMinutes?: number) => {
    socket?.emit('admin_ban_user', { targetUsername, reason, durationMinutes });
  };
  const adminUnbanUser = (targetUsername: string) => socket?.emit('admin_unban_user', { targetUsername });
  const adminResetUser2fa = (targetUsername: string) => socket?.emit('admin_reset_user_2fa', { targetUsername });
  const adminBanIp = (ip: string, reason?: string, durationMinutes?: number) => {
    socket?.emit('admin_ban_ip', { ip, reason, durationMinutes });
  };
  const adminUnbanIp = (ip: string) => socket?.emit('admin_unban_ip', { ip });
  const adminExportFullBackup = () => socket?.emit('admin_export_full_backup');
  const adminRestoreFullBackup = (bundle: unknown) => socket?.emit('admin_restore_full_backup', bundle);
  const adminTriggerBackupNow = () => socket?.emit('admin_trigger_backup_now');
  const adminRestoreScheduledBackup = (filename: string) => socket?.emit('admin_restore_scheduled_backup', { filename });
  const adminDeleteScheduledBackup = (filename: string) => socket?.emit('admin_delete_scheduled_backup', { filename });
  const adminTestWebhook = () => socket?.emit('admin_test_webhook');
  const adminPurgeMessages = (channelId: string, mode: 'last_n' | 'all', count?: number) => {
    socket?.emit('admin_purge_messages', { channelId, mode, count });
  };
  const adminResetUserPassword = (targetUsername: string, newPassword: string) => {
    socket?.emit('admin_reset_user_password', { targetUsername, newPassword });
  };
  const adminCreateChannel = (serverId: string, name: string, type: 'text' | 'voice') => {
    socket?.emit('admin_create_channel', { serverId, name, type });
  };
  const adminDeleteServer = (serverId: string) => socket?.emit('admin_delete_server', { serverId });
  const adminClearAuditLogs = () => socket?.emit('admin_clear_audit_logs');

  const fetchMyLicenses = async () => {
    socket?.emit('get_my_licenses');
    if (currentUser?.username) {
      try {
        const res = await authFetch(
          currentServerHost,
          `/api/master/user-licenses?username=${encodeURIComponent(currentUser.username)}`
        );
        if (res.ok) {
          const json = await res.json();
          if (json.licenses && json.licenses.length > 0) {
            setMyLicenses(json.licenses);
          }
        }
      } catch {}
    }
  };

  const storePurchaseLicense = (data: {
    serverName: string;
    maxSlots: number;
    expireDays: number;
    tier: 'Starter' | 'Pro' | 'Enterprise';
    paymentMethod?: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  }): Promise<{ success: boolean; license?: IssuedLicense; error?: string }> => {
    return new Promise((resolve) => {
      if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });
      let answered = false;
      const timer = setTimeout(() => {
        if (!answered) {
          answered = true;
          resolve({ success: false, error: 'İşlem zaman aşımına uğradı.' });
        }
      }, 6000);
      socket.emit('store_purchase_license', data);
      socket.once('store_purchase_response', (res: { success: boolean; license?: IssuedLicense; error?: string }) => {
        if (answered) return;
        answered = true;
        clearTimeout(timer);
        resolve(res);
      });
    });
  };

  const storeExtendLicense = (data: {
    licenseId: string;
    addDays: number;
    paymentMethod?: 'wallet' | 'credit_card' | 'bank_transfer' | 'crypto';
  }): Promise<{ success: boolean; license?: IssuedLicense; error?: string }> => {
    return new Promise((resolve) => {
      if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });
      let answered = false;
      const timer = setTimeout(() => {
        if (!answered) {
          answered = true;
          resolve({ success: false, error: 'İşlem zaman aşımına uğradı.' });
        }
      }, 6000);
      socket.emit('store_extend_license', data);
      socket.once('store_extend_response', (res: { success: boolean; license?: IssuedLicense; error?: string }) => {
        if (answered) return;
        answered = true;
        clearTimeout(timer);
        resolve(res);
      });
    });
  };

  const clearGeneratedLicense = () => setGeneratedLicense(null);

  const connectToDedicatedServer = (hostWithPort: string) => {
    const cleanHost = hostWithPort.replace(/^https?:\/\//, '').trim();
    if (!cleanHost) return;
    localStorage.setItem('dc_dedicated_server_host', cleanHost);
    setCurrentServerHost(cleanHost);
    cleanupWebRTC();
    window.location.reload();
  };

  const resetToMainServer = () => {
    localStorage.removeItem('dc_dedicated_server_host');
    const isNativeApp = isNativeAppRuntime();
    const isDevVite = typeof window !== 'undefined' && window.location.port === '5173';
    const defaultHost = isNativeApp
      ? 'ses.yahyakemalokutan.com'
      : !isDevVite && typeof window !== 'undefined' && window.location.host
        ? window.location.host
        : 'localhost:4000';
    setCurrentServerHost(defaultHost);
    cleanupWebRTC();
    window.location.reload();
  };

  const dismissAnnouncement = () => setSystemAnnouncement(null);

  return {
    login,
    verify2faLogin,
    loginWithSessionToken,
    requestRegisterChallenge,
    sendRegisterEmailCode,
    register,
    logout,
    fetchAdminData,
    adminChangeRole,
    adminSetAdminTier,
    adminKickUser,
    adminDeleteChannel,
    adminBroadcastAnnouncement,
    adminClearPinnedBanner,
    adminCreateRegInvite,
    adminDeleteRegInvite,
    adminTestSmtp,
    generateDedicatedLicense,
    adminRevokeLicense,
    adminActivateLicense,
    adminExtendLicense,
    adminUpdateStoreSettings,
    adminUpdateSystemConfig,
    adminClearConnectionLogs,
    adminUpdateWallet,
    adminBanUser,
    adminUnbanUser,
    adminResetUser2fa,
    adminBanIp,
    adminUnbanIp,
    adminExportFullBackup,
    adminRestoreFullBackup,
    adminTriggerBackupNow,
    adminRestoreScheduledBackup,
    adminDeleteScheduledBackup,
    adminTestWebhook,
    adminPurgeMessages,
    adminResetUserPassword,
    adminCreateChannel,
    adminDeleteServer,
    adminClearAuditLogs,
    fetchMyLicenses,
    storePurchaseLicense,
    storeExtendLicense,
    clearGeneratedLicense,
    connectToDedicatedServer,
    resetToMainServer,
    dismissAnnouncement,
  };
}
