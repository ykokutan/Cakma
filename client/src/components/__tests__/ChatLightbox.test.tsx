import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ensureLanguageLoaded } from '../../utils/i18n';
import { ChatLightbox } from '../ChatLightbox';

describe('ChatLightbox Component', () => {
  it('renders toolbar actions, zoom readout, aria-labels, and multi-image filmstrip', async () => {
    await ensureLanguageLoaded('en');
    const html = renderToStaticMarkup(
      <ChatLightbox
        images={[
          { url: 'https://cdn.example.com/a.gif', name: 'dance.gif', author: 'ada' },
          { url: 'https://cdn.example.com/b.png', name: 'screenshot.png', author: 'ada' },
        ]}
        currentIndex={0}
        onChangeIndex={() => {}}
        onClose={() => {}}
        language="en"
      />
    );

    expect(html).toContain('dance.gif');
    expect(html).toContain('@ada');
    expect(html).toContain('1 / 2');
    expect(html).toContain('data-testid="lightbox-zoom-value"');
    expect(html).toContain('%100');
    expect(html).toContain('aria-label="Zoom In (+)"');
    expect(html).toContain('aria-label="Rotate (R)"');
    expect(html).toContain('aria-label="Reset (100% / 0)"');
    expect(html).toContain('aria-label="Copy Link"');
    expect(html).toContain('data-thumb-idx="0"');
    expect(html).toContain('data-thumb-idx="1"');
  });
});
