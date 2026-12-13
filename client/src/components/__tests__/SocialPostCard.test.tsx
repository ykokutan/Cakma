import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SocialPostCard } from '../social/SocialPostCard';
import type { SocialPostView } from '../../types';

const samplePost: SocialPostView = {
  id: 'sp-test-1',
  authorUsername: 'EfeDev',
  author: {
    username: 'EfeDev',
    avatar: '🚀',
    role: 'admin',
    nameGradient: 'gold',
  },
  content: 'Yeni #cakma5 yayını @Ayse ile! İzle: https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  visibility: 'public',
  attachments: [],
  hashtags: ['cakma5'],
  mentions: ['ayse'],
  poll: {
    question: 'Hangi mod açık kalsın?',
    totalVotes: 5,
    options: [
      { id: 'opt-1', text: 'Akış + Hikaye', votesCount: 4, votedByMe: true },
      { id: 'opt-2', text: 'Yalnızca Ses', votesCount: 1, votedByMe: false },
    ],
  },
  voiceInvite: {
    serverId: 'srv-1',
    serverName: 'Ana Sunucu',
    channelId: 'vc-1',
    channelName: 'Sohbet Odası',
  },
  likesCount: 12,
  commentsCount: 3,
  repostsCount: 2,
  tipsTotalTry: 50,
  tipsCount: 1,
  likedByMe: true,
  repostedByMe: false,
  bookmarkedByMe: true,
  isPinnedOnProfile: true,
  canDelete: true,
  canPin: true,
  createdAt: '2026-12-13T12:00:00.000Z',
};

describe('SocialPostCard Component', () => {
  it('renders post tokens, poll options, voice invite card, click-to-play embed and interactive action buttons', () => {
    const html = renderToStaticMarkup(
      <SocialPostCard
        post={samplePost}
        host="http://127.0.0.1:3001"
        language="tr"
        onLike={vi.fn()}
        onRepost={vi.fn()}
        onQuote={vi.fn()}
        onBookmark={vi.fn()}
        onDelete={vi.fn()}
        onPin={vi.fn()}
        onVotePoll={vi.fn()}
        onTip={vi.fn().mockResolvedValue(true)}
        onShareToChat={vi.fn()}
        onReport={vi.fn()}
        onOpenProfile={vi.fn()}
        onFilterHashtag={vi.fn()}
        onOpenLightbox={vi.fn()}
        onJoinVoice={vi.fn()}
        onCommentCountIncrement={vi.fn()}
      />
    );

    expect(html).toContain('data-testid="social-post-card"');
    expect(html).toContain('@EfeDev');
    expect(html).toContain('#cakma5');
    expect(html).toContain('@Ayse');
    expect(html).toContain('Profile Sabitlendi');
    expect(html).toContain('Hangi mod açık kalsın?');
    expect(html).toContain('Akış + Hikaye');
    expect(html).toContain('80%');
    expect(html).toContain('Sohbet Odası');
    expect(html).toContain('data-testid="chat-media-embed-card"');
    expect(html).not.toContain('<iframe');
    expect(html).toContain('data-testid="social-like-btn"');
    expect(html).toContain('data-testid="social-comment-btn"');
    expect(html).toContain('data-testid="social-repost-btn"');
    expect(html).toContain('data-testid="social-tip-btn"');
    expect(html).toContain('₺50');
    expect(html).toContain('data-testid="social-bookmark-btn"');
  });
});
