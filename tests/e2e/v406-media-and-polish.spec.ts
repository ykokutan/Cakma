import { expect, test } from '@playwright/test';

function createSolidPortraitGif(width: number, height: number): Buffer {
  const header = Buffer.from([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, // GIF89a
    width & 0xff, (width >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff,
    0x80, // GCT flag=1, 2 colors
    0x00, 0x00,
    0x10, 0xb9, 0x81, // color 0: emerald-ish
    0x00, 0x00, 0x00, // color 1: black
    0x2c, // Image Descriptor
    0x00, 0x00, 0x00, 0x00,
    width & 0xff, (width >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff,
    0x00,
    0x08, // LZW minimum code size = 8 (9-bit codes: Clear=256, EOI=257)
  ]);

  const bytes: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;
  const emitCode = (code: number) => {
    bitBuf |= (code & 0x1ff) << bitCount;
    bitCount += 9;
    while (bitCount >= 8) {
      bytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  emitCode(256); // Clear
  const totalPixels = width * height;
  let emittedSinceClear = 0;
  for (let i = 0; i < totalPixels; i++) {
    emitCode(0);
    emittedSinceClear += 1;
    if (emittedSinceClear >= 200) {
      emitCode(256); // Reset before 9-bit table fills
      emittedSinceClear = 0;
    }
  }
  emitCode(257); // EOI
  if (bitCount > 0) bytes.push(bitBuf & 0xff);

  const subBlocks: number[] = [];
  for (let offset = 0; offset < bytes.length; offset += 255) {
    const chunk = bytes.slice(offset, offset + 255);
    subBlocks.push(chunk.length, ...chunk);
  }
  subBlocks.push(0x00, 0x3b); // Block terminator + GIF trailer

  return Buffer.concat([header, Buffer.from(subBlocks)]);
}

test.describe('Çakma v4.0.6 Tight Media Cards, Lightbox & Polish Suite', () => {
  test('renders tight w-fit portrait GIF card with zero right gap, shows GIF badge & operates Lightbox', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Auth version badge & login
    await page.goto('/');
    await expect(page.getByText(/^v\d+\.\d+\.\d+$/).first()).toBeVisible();

    await page.locator('input[autocomplete="username"]').fill('e2e_admin');
    await page.locator('input[type="password"]').first().fill('E2eTestPass!123');
    await page.getByRole('button', { name: 'Oturum Aç' }).click();
    await expect(page.getByRole('heading', { name: '#genel' })).toBeVisible({ timeout: 15_000 });

    // 2. Upload portrait 80x160 GIF attachment and send message
    const gifBuffer = createSolidPortraitGif(80, 160);
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: 'portrait-test.gif',
      mimeType: 'image/gif',
      buffer: gifBuffer,
    });

    await expect(page.getByText('portrait-test.gif').first()).toBeVisible({ timeout: 10_000 });
    const composer = page.locator('textarea[aria-label="Mesaj yaz"]');
    await composer.focus();
    await composer.press('Enter');

    // 3. Assert single card tightly hugs rendered image width (no empty black box on the right!)
    const card = page.getByTestId('chat-media-single-card').last();
    await expect(card).toBeVisible({ timeout: 10_000 });
    const img = card.locator('img').first();
    await expect(img).toBeVisible();

    await expect
      .poll(async () => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);

    const cardBox = await card.boundingBox();
    const imgBox = await img.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(imgBox).not.toBeNull();
    expect(cardBox!.width).toBeLessThanOrEqual(imgBox!.width + 6);
    expect(cardBox!.width).toBeLessThan(200);

    // GIF corner badge visible on single card
    await expect(card.getByTestId('chat-media-gif-badge')).toBeVisible();

    // 4. Open Lightbox -> zoom, rotate, reset with '0', close with 'Escape'
    await img.click();
    const zoomValue = page.getByTestId('lightbox-zoom-value');
    await expect(zoomValue).toBeVisible({ timeout: 5_000 });
    await expect(zoomValue).toHaveText('%100');

    await page.getByRole('button', { name: 'Yakınlaştır (+)' }).click();
    await expect(zoomValue).toHaveText('%125');

    await page.keyboard.press('r');
    await page.keyboard.press('0');
    await expect(zoomValue).toHaveText('%100');

    await page.keyboard.press('Escape');
    await expect(zoomValue).toHaveCount(0);

    // 5. Settings -> About & Version shows v4.0.6 changelog
    await page.locator('button[aria-label="Ayarlar"]:visible').first().click();
    const settingsDialog = page.getByRole('dialog', { name: 'AYARLAR' });
    await expect(settingsDialog).toBeVisible({ timeout: 5_000 });
    await settingsDialog.getByRole('button', { name: /Hakkında & Sürüm/i }).first().click();
    await expect(settingsDialog.getByText(/v4\.0\.6 — Sıkı Medya Kartları/).first()).toBeVisible({
      timeout: 5_000,
    });
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });
});
