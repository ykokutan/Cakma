import type { User } from '../types';
import { computeVariableVirtualWindow } from './virtualWindow';

export const MEMBER_GROUP_HEADER_HEIGHT = 32;
export const MEMBER_ROW_HEIGHT = 54;

export interface MemberListGroupInput {
  roleName: string;
  roleColor: string;
  users: User[];
}

export type MemberListVirtualItem =
  | {
      type: 'header';
      key: string;
      roleName: string;
      roleColor: string;
      count: number;
      height: number;
    }
  | {
      type: 'member';
      key: string;
      user: User;
      height: number;
    };

export interface MemberListVirtualWindow {
  items: MemberListVirtualItem[];
  visibleItems: MemberListVirtualItem[];
  virtualized: boolean;
  startIndex: number;
  endIndex: number;
  paddingTop: number;
  paddingBottom: number;
  totalMembers: number;
}

export function flattenMemberGroups(groups: MemberListGroupInput[]): {
  items: MemberListVirtualItem[];
  totalMembers: number;
} {
  const items: MemberListVirtualItem[] = [];
  let totalMembers = 0;

  for (const group of groups) {
    if (group.users.length === 0) continue;
    items.push({
      type: 'header',
      key: `hdr:${group.roleName}`,
      roleName: group.roleName,
      roleColor: group.roleColor,
      count: group.users.length,
      height: MEMBER_GROUP_HEADER_HEIGHT,
    });
    for (const user of group.users) {
      totalMembers += 1;
      items.push({
        type: 'member',
        key: `usr:${user.id}:${user.username}`,
        user,
        height: MEMBER_ROW_HEIGHT,
      });
    }
  }

  return { items, totalMembers };
}

export function computeMemberListVirtualWindow(input: {
  groups: MemberListGroupInput[];
  scrollTop: number;
  viewportHeight: number;
  overscan?: number;
}): MemberListVirtualWindow {
  const { items, totalMembers } = flattenMemberGroups(input.groups);
  const win = computeVariableVirtualWindow({
    itemHeights: items.map((i) => i.height),
    scrollTop: input.scrollTop,
    viewportHeight: input.viewportHeight,
    overscan: input.overscan ?? 8,
  });

  return {
    items,
    visibleItems: items.slice(win.startIndex, win.endIndex),
    virtualized: win.virtualized,
    startIndex: win.startIndex,
    endIndex: win.endIndex,
    paddingTop: win.paddingTop,
    paddingBottom: win.paddingBottom,
    totalMembers,
  };
}
