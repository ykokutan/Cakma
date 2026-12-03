export interface SpatialAmbientPalette {
  primaryRgb: string;
  secondaryRgb: string;
}

const HASH_PALETTES: SpatialAmbientPalette[] = [
  { primaryRgb: '59, 130, 246', secondaryRgb: '99, 102, 241' },
  { primaryRgb: '16, 185, 129', secondaryRgb: '14, 165, 233' },
  { primaryRgb: '139, 92, 246', secondaryRgb: '236, 72, 153' },
  { primaryRgb: '245, 158, 11', secondaryRgb: '244, 63, 94' },
  { primaryRgb: '6, 182, 212', secondaryRgb: '59, 130, 246' },
];

/**
 * Derives subtle dual ambient RGB tuples from an active server's banner/name.
 * Returns null for Direct Messages or missing servers so the global theme accent leads.
 */
export function deriveServerAmbientRgb(
  server?: { id?: string; name?: string; bannerGradient?: string } | null
): SpatialAmbientPalette | null {
  if (!server || server.id === 'direct-messages') {
    return null;
  }

  const grad = String(server.bannerGradient || '').toLowerCase();
  if (grad.includes('emerald') || grad.includes('teal') || grad.includes('green')) {
    return { primaryRgb: '16, 185, 129', secondaryRgb: '20, 184, 166' };
  }
  if (grad.includes('rose') || grad.includes('sunset') || grad.includes('red') || grad.includes('orange')) {
    return { primaryRgb: '244, 63, 94', secondaryRgb: '249, 115, 22' };
  }
  if (grad.includes('cyan') || grad.includes('ocean') || grad.includes('sky')) {
    return { primaryRgb: '14, 165, 233', secondaryRgb: '59, 130, 246' };
  }
  if (grad.includes('purple') || grad.includes('cyber') || grad.includes('fuchsia') || grad.includes('violet')) {
    return { primaryRgb: '139, 92, 246', secondaryRgb: '217, 70, 239' };
  }
  if (grad.includes('amber') || grad.includes('gold') || grad.includes('yellow')) {
    return { primaryRgb: '245, 158, 11', secondaryRgb: '234, 88, 12' };
  }
  if (grad.includes('indigo') || grad.includes('blue')) {
    return { primaryRgb: '99, 102, 241', secondaryRgb: '56, 189, 248' };
  }

  const seed = String(server.name || server.id || 'cakma');
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return HASH_PALETTES[hash % HASH_PALETTES.length];
}

/**
 * Determines whether Smart GPU Saver mode should reduce glass blur & pause ambient loops
 * while the app is backgrounded, minimized, or a detected game is running.
 */
export function shouldEnableSmartGpuSaver(params: {
  documentHidden: boolean;
  hasActiveGame: boolean;
  reduceMotion?: boolean;
}): boolean {
  return Boolean(params.documentHidden || params.hasActiveGame || params.reduceMotion);
}

/**
 * Determines whether the voice/stream floating control dock should subtly dim for a cinema view.
 */
export function shouldDimStageControls(params: {
  hasActiveStream: boolean;
  pointerIdle: boolean;
  menuOpen: boolean;
}): boolean {
  return Boolean(params.hasActiveStream && params.pointerIdle && !params.menuOpen);
}
