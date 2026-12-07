export const MAX_MULTI_MEDIA_QUEUE = 6;
export const DEFAULT_WEBP_MAX_DIMENSION = 1920;
export const DEFAULT_WEBP_QUALITY = 0.84;

export interface CompressedImageResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

const COMPRESSIBLE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/bmp']);

export function computeResizedDimensions(
  width: number,
  height: number,
  maxDimension: number = DEFAULT_WEBP_MAX_DIMENSION
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const largest = Math.max(width, height);
  if (largest <= maxDimension) {
    return { width, height };
  }
  const scale = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function compressImageFileToWebP(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<CompressedImageResult> {
  const originalBytes = file.size;
  const lowerType = (file.type || '').toLowerCase();
  if (!COMPRESSIBLE_IMAGE_TYPES.has(lowerType) || typeof document === 'undefined') {
    return { file, compressed: false, originalBytes, finalBytes: originalBytes };
  }

  const maxDimension = options?.maxDimension ?? DEFAULT_WEBP_MAX_DIMENSION;
  const quality = options?.quality ?? DEFAULT_WEBP_QUALITY;

  try {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = imgUrl;
      });

      const target = computeResizedDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, maxDimension);
      const canvas = document.createElement('canvas');
      canvas.width = target.width;
      canvas.height = target.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { file, compressed: false, originalBytes, finalBytes: originalBytes };
      }
      ctx.drawImage(img, 0, 0, target.width, target.height);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((res) => resolve(res), 'image/webp', quality);
      });
      if (!blob || blob.size <= 0 || blob.size >= originalBytes) {
        return { file, compressed: false, originalBytes, finalBytes: originalBytes };
      }

      const webpName = file.name.replace(/\.(png|jpe?g|bmp)$/i, '') + '.webp';
      const nextFile = new File([blob], webpName, {
        type: 'image/webp',
        lastModified: file.lastModified,
      });
      return {
        file: nextFile,
        compressed: true,
        originalBytes,
        finalBytes: nextFile.size,
      };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  } catch {
    return { file, compressed: false, originalBytes, finalBytes: originalBytes };
  }
}

export function formatCompressionSummary(results: CompressedImageResult[]): string {
  const compressedItems = results.filter((r) => r.compressed && r.finalBytes < r.originalBytes);
  if (compressedItems.length === 0) return '';
  const savedBytes = compressedItems.reduce(
    (sum, item) => sum + Math.max(0, item.originalBytes - item.finalBytes),
    0
  );
  const savedLabel =
    savedBytes >= 1024 * 1024
      ? `${(savedBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(savedBytes / 1024))} KB`;
  return `${compressedItems.length} görsel WebP ile optimize edildi (${savedLabel} tasarruf)`;
}
