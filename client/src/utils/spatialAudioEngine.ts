export interface SpatialPoint {
  x: number; // -1 (tam sol) .. +1 (tam sağ)
  y: number; // 0 (dinleyiciye yakın) .. +1 (uzak sahne)
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Verilen katılımcı listesini dinleyicinin önünde yarım daire (auto-stereo) düzeninde konumlandırır.
 */
export function computeAutoStereoPositions(peerIds: string[]): Record<string, SpatialPoint> {
  const uniqueIds = Array.from(new Set(peerIds.map((id) => String(id || '').trim()).filter(Boolean)));
  const count = uniqueIds.length;
  const result: Record<string, SpatialPoint> = {};
  if (count === 0) return result;
  if (count === 1) {
    result[uniqueIds[0]] = { x: 0, y: 0.25 };
    return result;
  }

  const maxAngleRad = (72 * Math.PI) / 180;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const angle = -maxAngleRad + t * 2 * maxAngleRad;
    const radius = count > 5 && i % 2 === 1 ? 0.58 : 0.42;
    const x = Number(clamp(radius * Math.sin(angle), -1, 1).toFixed(3));
    const y = Number(clamp(radius * Math.cos(angle), 0, 1).toFixed(3));
    result[uniqueIds[i]] = { x, y };
  }
  return result;
}

/**
 * 2D radar koordinatından StereoPanner (-1..+1) ve mesafe zayıflatma kazancı (0.55..1.0) üretir.
 */
export function computeSpatialPanAndGain(point?: SpatialPoint | null): {
  pan: number;
  distanceGain: number;
} {
  if (!point) {
    return { pan: 0, distanceGain: 1 };
  }
  const x = clamp(point.x, -1, 1);
  const y = clamp(point.y, 0, 1);
  const pan = Number(clamp(x, -1, 1).toFixed(3));
  const distance = Math.min(1, Math.hypot(x, y));
  const distanceGain = Number(clamp(1 - distance * 0.45, 0.55, 1).toFixed(3));
  return { pan, distanceGain };
}
