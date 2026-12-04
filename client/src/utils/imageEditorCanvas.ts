export type CropAspectRatio = 'original' | '16:9' | '1:1';
export type AnnotationTool = 'none' | 'pen' | 'arrow' | 'rect' | 'blur';
export type RotationDegrees = 0 | 90 | 180 | 270;

export const ANNOTATION_COLORS = ['#ef4444', '#22d3ee', '#facc15', '#22c55e'] as const;

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface AnnotationStroke {
  id: string;
  tool: Exclude<AnnotationTool, 'none'>;
  color: string;
  points: NormalizedPoint[];
  strokeWidthRatio?: number;
}

export function rotateQuarterTurn(deg: RotationDegrees): RotationDegrees {
  return ((deg + 90) % 360) as RotationDegrees;
}

export function computeRotatedDimensions(
  natW: number,
  natH: number,
  rotation: RotationDegrees
): { width: number; height: number } {
  const w = Math.max(1, Math.round(natW));
  const h = Math.max(1, Math.round(natH));
  if (rotation === 90 || rotation === 270) {
    return { width: h, height: w };
  }
  return { width: w, height: h };
}

export function computeCropRect(
  width: number,
  height: number,
  aspect: CropAspectRatio
): { sx: number; sy: number; sw: number; sh: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  if (aspect === 'original') {
    return { sx: 0, sy: 0, sw: safeW, sh: safeH };
  }
  const targetRatio = aspect === '16:9' ? 16 / 9 : 1;
  const sourceRatio = safeW / safeH;
  if (sourceRatio > targetRatio) {
    const sw = Math.max(1, Math.round(safeH * targetRatio));
    return { sx: Math.round((safeW - sw) / 2), sy: 0, sw, sh: safeH };
  }
  if (sourceRatio < targetRatio) {
    const sh = Math.max(1, Math.round(safeW / targetRatio));
    return { sx: 0, sy: Math.round((safeH - sh) / 2), sw: safeW, sh };
  }
  return { sx: 0, sy: 0, sw: safeW, sh: safeH };
}

export function drawRotatedImage(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  natW: number,
  natH: number,
  targetW: number,
  targetH: number,
  rotation: RotationDegrees
): void {
  ctx.save();
  if (rotation === 90) {
    ctx.translate(targetW, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, 0, 0, natW, natH, 0, 0, targetH, targetW);
  } else if (rotation === 180) {
    ctx.translate(targetW, targetH);
    ctx.rotate(Math.PI);
    ctx.drawImage(img, 0, 0, natW, natH, 0, 0, targetW, targetH);
  } else if (rotation === 270) {
    ctx.translate(0, targetH);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(img, 0, 0, natW, natH, 0, 0, targetH, targetW);
  } else {
    ctx.drawImage(img, 0, 0, natW, natH, 0, 0, targetW, targetH);
  }
  ctx.restore();
}

export function applyMosaicBrushAtPoint(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  cx: number,
  cy: number,
  brushRadiusPx: number,
  blockSizePx = 10
): void {
  const x0 = Math.max(0, Math.floor(cx - brushRadiusPx));
  const y0 = Math.max(0, Math.floor(cy - brushRadiusPx));
  const x1 = Math.min(canvasWidth, Math.ceil(cx + brushRadiusPx));
  const y1 = Math.min(canvasHeight, Math.ceil(cy + brushRadiusPx));
  const regionW = x1 - x0;
  const regionH = y1 - y0;
  if (regionW <= 0 || regionH <= 0) return;

  const imgData = ctx.getImageData(x0, y0, regionW, regionH);
  const data = imgData.data;
  const block = Math.max(4, Math.round(blockSizePx));
  const rSq = brushRadiusPx * brushRadiusPx;

  for (let by = 0; by < regionH; by += block) {
    for (let bx = 0; bx < regionW; bx += block) {
      const worldCenterX = x0 + bx + block * 0.5;
      const worldCenterY = y0 + by + block * 0.5;
      const dx = worldCenterX - cx;
      const dy = worldCenterY - cy;
      if (dx * dx + dy * dy > rSq) continue;

      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      const maxPy = Math.min(regionH, by + block);
      const maxPx = Math.min(regionW, bx + block);
      for (let py = by; py < maxPy; py++) {
        for (let px = bx; px < maxPx; px++) {
          const idx = (py * regionW + px) * 4;
          r += data[idx];
          g += data[idx + 1];
          b += data[idx + 2];
          count++;
        }
      }
      if (count > 0) {
        ctx.fillStyle = `rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})`;
        ctx.fillRect(x0 + bx, y0 + by, maxPx - bx, maxPy - by);
      }
    }
  }
}

export function renderAnnotationsOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: AnnotationStroke[]
): void {
  const minDim = Math.max(1, Math.min(width, height));

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;

    if (stroke.tool === 'blur') {
      const brushRadius = Math.max(12, Math.round(minDim * 0.042));
      const blockSize = Math.max(6, Math.round(minDim * 0.018));
      let lastX = -9999;
      let lastY = -9999;
      for (const pt of stroke.points) {
        const px = pt.x * width;
        const py = pt.y * height;
        if (Math.hypot(px - lastX, py - lastY) >= brushRadius * 0.45) {
          applyMosaicBrushAtPoint(ctx, width, height, px, py, brushRadius, blockSize);
          lastX = px;
          lastY = py;
        }
      }
      continue;
    }

    const lineWidth = Math.max(2.5, Math.round(minDim * (stroke.strokeWidthRatio || 0.008)));
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.tool === 'pen') {
      ctx.beginPath();
      const first = stroke.points[0];
      ctx.moveTo(first.x * width, first.y * height);
      if (stroke.points.length === 1) {
        ctx.lineTo(first.x * width + 0.5, first.y * height + 0.5);
      } else {
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x * width, stroke.points[i].y * height);
        }
      }
      ctx.stroke();
    } else if (stroke.tool === 'rect') {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      const rx = start.x * width;
      const ry = start.y * height;
      const rw = (end.x - start.x) * width;
      const rh = (end.y - start.y) * height;
      ctx.strokeRect(rx, ry, rw, rh);
    } else if (stroke.tool === 'arrow') {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      const sx = start.x * width;
      const sy = start.y * height;
      const ex = end.x * width;
      const ey = end.y * height;
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = Math.max(12, lineWidth * 3.8);

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(
        ex - headLen * Math.cos(angle - Math.PI / 6),
        ey - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        ex - headLen * Math.cos(angle + Math.PI / 6),
        ey - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}
