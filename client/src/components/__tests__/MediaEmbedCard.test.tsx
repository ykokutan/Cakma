import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MediaEmbedCard } from '../chat/MediaEmbedCard';

describe('MediaEmbedCard Component', () => {
  it('renders click-to-play YouTube card with thumbnail and zero eager iframe', () => {
    const html = renderToStaticMarkup(
      <MediaEmbedCard text="Şuna bak https://www.youtube.com/watch?v=dQw4w9WgXcQ" language="tr" />
    );
    expect(html).toContain('data-testid="chat-media-embed-card"');
    expect(html).toContain('data-embed-provider="youtube"');
    expect(html).toContain('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(html).toContain('Videoyu Oynat');
    expect(html).not.toContain('<iframe');
  });

  it('renders click-to-play Spotify card with safe external link and zero eager iframe', () => {
    const html = renderToStaticMarkup(
      <MediaEmbedCard text="https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT" language="tr" />
    );
    expect(html).toContain('data-testid="chat-media-embed-card"');
    expect(html).toContain('data-embed-provider="spotify"');
    expect(html).toContain('Spotify Oynatıcıyı Aç');
    expect(html).toContain('target="_blank"');
    expect(html).not.toContain('<iframe');
  });

  it('returns empty markup for non-media text', () => {
    const html = renderToStaticMarkup(<MediaEmbedCard text="Normal mesaj" language="tr" />);
    expect(html).toBe('');
  });
});
