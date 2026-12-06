import type { AdminTier, User } from '../types';

export type ClientAdminPermission =
  | 'view_overview'
  | 'manage_system_config'
  | 'manage_backups'
  | 'manage_users_moderation'
  | 'manage_users_roles'
  | 'manage_servers'
  | 'manage_infrastructure'
  | 'manage_store'
  | 'manage_broadcast'
  | 'view_audit_logs'
  | 'manage_reports'
  | 'manage_tools';

export const ADMIN_TIER_META: Record<
  AdminTier,
  { label: string; shortLabel: string; tone: 'amber' | 'sky' | 'emerald' }
> = {
  super_admin: { label: 'Süper Admin', shortLabel: 'Süper', tone: 'amber' },
  operator: { label: 'Operatör', shortLabel: 'Operatör', tone: 'sky' },
  moderator: { label: 'Moderatör', shortLabel: 'Mod', tone: 'emerald' },
};

const TIER_PERMS: Record<AdminTier, ReadonlySet<ClientAdminPermission>> = {
  super_admin: new Set<ClientAdminPermission>([
    'view_overview',
    'manage_system_config',
    'manage_backups',
    'manage_users_moderation',
    'manage_users_roles',
    'manage_servers',
    'manage_infrastructure',
    'manage_store',
    'manage_broadcast',
    'view_audit_logs',
    'manage_reports',
    'manage_tools',
  ]),
  operator: new Set<ClientAdminPermission>([
    'view_overview',
    'manage_servers',
    'manage_infrastructure',
    'manage_broadcast',
    'view_audit_logs',
    'manage_tools',
  ]),
  moderator: new Set<ClientAdminPermission>([
    'view_overview',
    'manage_users_moderation',
    'manage_reports',
    'view_audit_logs',
  ]),
};

export function resolveClientAdminTier(
  user: Pick<User, 'role' | 'adminTier'> | { role?: 'admin' | 'user'; adminTier?: AdminTier } | null | undefined
): AdminTier | null {
  if (!user || user.role !== 'admin') return null;
  if (user.adminTier === 'super_admin' || user.adminTier === 'operator' || user.adminTier === 'moderator') {
    return user.adminTier;
  }
  return 'super_admin';
}

export function hasClientAdminPermission(
  user: Pick<User, 'role' | 'adminTier'> | { role?: 'admin' | 'user'; adminTier?: AdminTier } | null | undefined,
  permission: ClientAdminPermission
): boolean {
  const tier = resolveClientAdminTier(user);
  if (!tier) return false;
  return TIER_PERMS[tier].has(permission);
}
