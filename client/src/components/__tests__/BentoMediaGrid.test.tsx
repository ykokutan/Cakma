import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ensureLanguageLoaded } from '../../utils/i18n';
import { BentoMediaGrid } from '../chat/BentoMediaGrid';

describe('BentoMediaGrid Component', () => {
  it('renders single portrait/GIF images in a tight w-fit card without right-side gap and shows GIF badge', () => {
    const gifHtml = renderToStaticMarkup(
      <BentoMediaGrid
        items={[{ id: 'att-gif', url: 'https://cdn.example.com/reaction.gif?v=1', name: 'reaction.gif' }]}
        onOpenLightbox={() => {}}
      />
    );

    expect(gifHtml).toContain('data-testid="chat-media-single-card"');
    expect(gifHtml).toContain('inline-block w-fit');
    expect(gifHtml).toContain('object-contain');
    expect(gifHtml).toContain('data-testid="chat-media-gif-badge"');
    expect(gifHtml).toContain('Bağlantıyı Kopyala');

    const pngHtml = renderToStaticMarkup(
      <BentoMediaGrid
        items={[{ id: 'att-png', url: 'https://cdn.example.com/photo.png', name: 'photo.png' }]}
        onOpenLightbox={() => {}}
      />
    );

    expect(pngHtml).toContain('data-testid="chat-media-single-card"');
    expect(pngHtml).not.toContain('data-testid="chat-media-gif-badge"');
  });

  it('masks spoiler images cleanly and renders multi-image grid layout with localized labels', async () => {
    await ensureLanguageLoaded('en');
    const spoilerHtml = renderToStaticMarkup(
      <BentoMediaGrid
        items={[{ id: 'att-sp', url: '/uploads/secret.gif', name: 'SPOILER_secret.gif', spoiler: true }]}
        onOpenLightbox={() => {}}
        language="en"
      />
    );

    expect(spoilerHtml).toContain('SPOILER · Show');
    expect(spoilerHtml).toContain('blur-2xl');
    expect(spoilerHtml).not.toContain('data-testid="chat-media-gif-badge"');

    const multiHtml = renderToStaticMarkup(
      <BentoMediaGrid
        items={[
          { id: 'm1', url: '/uploads/1.png', name: '1.png' },
          { id: 'm2', url: '/uploads/2.png', name: '2.png' },
          { id: 'm3', url: '/uploads/3.png', name: '3.png' },
        ]}
        onOpenLightbox={() => {}}
      />
    );

    expect(multiHtml).not.toContain('data-testid="chat-media-single-card"');
    expect(multiHtml).toContain('grid-cols-2');
    expect(multiHtml).toContain('3.png görselini büyüt');
  });
});
