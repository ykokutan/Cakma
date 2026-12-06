import type { RegisteredAccount, User } from '../types.js';

export type AdminTier = 'super_admin' | 'operator' | 'moderator';

export type AdminPermission =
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

export const ADMIN_TIER_PERMISSIONS: Record<AdminTier, ReadonlySet<AdminPermission>> = {
  super_admin: new Set<AdminPermission>([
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
  operator: new Set<AdminPermission>([
    'view_overview',
    'manage_servers',
    'manage_infrastructure',
    'manage_broadcast',
    'view_audit_logs',
    'manage_tools',
  ]),
  moderator: new Set<AdminPermission>([
    'view_overview',
    'manage_users_moderation',
    'manage_reports',
    'view_audit_logs',
  ]),
};

export function isValidAdminTier(value: unknown): value is AdminTier {
  return value === 'super_admin' || value === 'operator' || value === 'moderator';
}

/**
 * Resolves the effective admin tier. Legacy admins without an explicit `adminTier`
 * default to `super_admin` to stay backward-compatible.
 */
export function resolveAdminTier(
  accountOrUser: Pick<RegisteredAccount | User, 'role' | 'adminTier'> | undefined | null
): AdminTier | null {
  if (!accountOrUser || accountOrUser.role !== 'admin') {
    return null;
  }
  return isValidAdminTier(accountOrUser.adminTier) ? accountOrUser.adminTier : 'super_admin';
}

export function hasAdminPermission(
  accountOrUser: Pick<RegisteredAccount | User, 'role' | 'adminTier'> | undefined | null,
  permission: AdminPermission
): boolean {
  const tier = resolveAdminTier(accountOrUser);
  if (!tier) return false;
  return ADMIN_TIER_PERMISSIONS[tier].has(permission);
}
