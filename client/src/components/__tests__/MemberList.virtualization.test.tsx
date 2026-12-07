import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Server, User } from '../../types';
import {
  computeMemberListVirtualWindow,
  MEMBER_GROUP_HEADER_HEIGHT,
  MEMBER_ROW_HEIGHT,
  type MemberListGroupInput,
} from '../../utils/memberListVirtualizer';
import { AuthContext, type AuthContextValue } from '../../context/AuthContext';
import { ChatContext, type ChatContextValue } from '../../context/ChatContext';
import { VoiceContext, type VoiceContextValue } from '../../context/VoiceContext';
import { SocialContext, type SocialContextValue } from '../../context/SocialContext';
import { WorkspaceContext, type WorkspaceContextValue } from '../../context/WorkspaceContext';
import { MemberList } from '../MemberList';

function makeSyntheticUsers(count: number, prefix: string, status: User['status'] = 'online'): User[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${prefix}-${idx}`,
    username: `${prefix}_user_${String(idx).padStart(3, '0')}`,
    avatar: '🎮',
    status,
    role: 'user',
    isMuted: false,
    isDeafened: false,
    isSpeaking: false,
  }));
}

describe('v4.0.5 MemberList Virtualization (500+ Members)', () => {
  it('bounds rendered DOM items for 550 members and updates visible window when scrolled', () => {
    const admins = makeSyntheticUsers(50, 'adm', 'online');
    const regulars = makeSyntheticUsers(300, 'on', 'online');
    const offline = makeSyntheticUsers(200, 'off', 'offline');

    const groups: MemberListGroupInput[] = [
      { roleName: 'Yönetici', roleColor: '#ef4444', users: admins },
      { roleName: 'Çevrimiçi', roleColor: '#94a3b8', users: regulars },
      { roleName: 'Çevrimdışı', roleColor: '#64748b', users: offline },
    ];

    const topWin = computeMemberListVirtualWindow({
      groups,
      scrollTop: 0,
      viewportHeight: 600,
      overscan: 6,
    });

    expect(topWin.totalMembers).toBe(550);
    expect(topWin.virtualized).toBe(true);
    expect(topWin.paddingTop).toBe(0);
    expect(topWin.paddingBottom).toBeGreaterThan(20_000);
    // Bounded DOM slice instead of rendering all 550 members
    expect(topWin.visibleItems.length).toBeLessThan(30);
    expect(topWin.visibleItems[0].type).toBe('header');
    expect(topWin.visibleItems[1].type).toBe('member');

    const midScrollTop = 10_000;
    const midWin = computeMemberListVirtualWindow({
      groups,
      scrollTop: midScrollTop,
      viewportHeight: 600,
      overscan: 6,
    });

    expect(midWin.startIndex).toBeGreaterThan(150);
    expect(midWin.paddingTop).toBeGreaterThan(5_000);
    expect(midWin.visibleItems.length).toBeLessThan(30);
    expect(midWin.visibleItems[0].key).not.toBe(topWin.visibleItems[0].key);

    // Total cumulative height consistency check
    const expectedTotalHeight = 3 * MEMBER_GROUP_HEADER_HEIGHT + 550 * MEMBER_ROW_HEIGHT;
    const midWindowInnerHeight = midWin.visibleItems.reduce((sum, item) => sum + item.height, 0);
    expect(midWin.paddingTop + midWindowInnerHeight + midWin.paddingBottom).toBe(expectedTotalHeight);
  });

  it('renders MemberList component with 520 members while keeping bounded row nodes in markup', () => {
    const online = makeSyntheticUsers(320, 'srv_on', 'online');
    const offline = makeSyntheticUsers(200, 'srv_off', 'offline');
    const activeServer: Server = {
      id: 'srv-big',
      name: 'Büyük Topluluk',
      ownerId: 'srv_on-0',
      channels: [{ id: 'ch-1', name: 'genel', type: 'text', serverId: 'srv-big' }],
      roles: [
        {
          id: 'role-everyone',
          name: '@everyone',
          color: '#94a3b8',
          position: 99,
          permissions: ['send_messages'],
          isDefault: true,
        },
      ],
      members: [...online, ...offline].map((u, idx) => ({
        userId: u.id,
        username: u.username,
        avatar: u.avatar,
        roleIds: ['role-everyone'],
        joinedAt: '2026-12-01',
        isOwner: idx === 0,
      })),
    };

    const html = renderToStaticMarkup(
      <AuthContext.Provider
        value={{ currentUser: online[0], language: 'tr' } as unknown as AuthContextValue}
      >
        <ChatContext.Provider
          value={{ onlineUsers: online, activeServer, openDirectMessage: () => {} } as unknown as ChatContextValue}
        >
          <VoiceContext.Provider
            value={{ connectedVoiceChannelId: null } as unknown as VoiceContextValue}
          >
            <SocialContext.Provider
              value={{ startDirectCall: () => {} } as unknown as SocialContextValue}
            >
              <WorkspaceContext.Provider
                value={{ moveVoiceUser: () => {}, adminKickUser: () => {} } as unknown as WorkspaceContextValue}
              >
                <MemberList onOpenProfile={() => {}} />
              </WorkspaceContext.Provider>
            </SocialContext.Provider>
          </VoiceContext.Provider>
        </ChatContext.Provider>
      </AuthContext.Provider>
    );

    expect(html).toContain('data-virtualized="true"');
    expect(html).toContain('srv_on_user_000');
    expect(html).not.toContain('srv_off_user_199');
    const renderedMembersCount = (html.match(/profilini görüntüle/g) || []).length;
    expect(renderedMembersCount).toBeGreaterThan(0);
    expect(renderedMembersCount).toBeLessThan(35);
  });
});
