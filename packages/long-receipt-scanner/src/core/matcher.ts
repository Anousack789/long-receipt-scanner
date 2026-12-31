import type { MatchResult, RgbaFrame } from "../types";

export interface MatchOptions {
  /** Maximum downward shift as a fraction of frame height (default: 0.65) */
  maxShiftRatio?: number;
  /** Maximum horizontal shift in source pixels (default: 8% of frame width) */
  maxDxPx?: number;
  /** Target width for downscaled grayscale correlation (default: 160) */
  analysisWidth?: number;
}

interface GrayscaleImage {
  data: Float32Array;
  width: number;
  height: number;
}

function toDownscaledGrayscale(frame: RgbaFrame, targetWidth: number): GrayscaleImage {
  const srcW = frame.width;
  const srcH = frame.height;
  const src = frame.data;

  const outW = Math.min(srcW, Math.max(16, Math.round(targetWidth)));
  const scale = outW / srcW;
  const outH = Math.max(16, Math.round(srcH * scale));
  const out = new Float32Array(outW * outH);

  if (outW === srcW && outH === srcH) {
    for (let i = 0, p = 0; i < out.length; i++, p += 4) {
      out[i] = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
    }
    return { data: out, width: outW, height: outH };
  }

  // Area-averaged box downscale for alias-free correlation
  const xRatio = srcW / outW;
  const yRatio = srcH / outH;

  for (let y = 0; y < outH; y++) {
    const sy0 = Math.floor(y * yRatio);
    const sy1 = Math.min(srcH, Math.max(sy0 + 1, Math.ceil((y + 1) * yRatio)));
    for (let x = 0; x < outW; x++) {
      const sx0 = Math.floor(x * xRatio);
      const sx1 = Math.min(srcW, Math.max(sx0 + 1, Math.ceil((x + 1) * xRatio)));
      let sum = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        const rowOffset = sy * srcW;
        for (let sx = sx0; sx < sx1; sx++) {
          const p = (rowOffset + sx) * 4;
          sum += 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
          count++;
        }
      }
      out[y * outW + x] = count > 0 ? sum / count : 0;
    }
  }

  return { data: out, width: outW, height: outH };
}

function bandVariance(
  img: GrayscaleImage,
  x0: number,
  y0: number,
  w: number,
  h: number,
): number {
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = y0; y < y0 + h; y++) {
    const row = y * img.width;
    for (let x = x0; x < x0 + w; x++) {
      const v = img.data[row + x];
      sum += v;
      sumSq += v * v;
      count++;
    }
  }
  if (count === 0) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

function computeNcc(
  prev: GrayscaleImage,
  next: GrayscaleImage,
  tX: number,
  tY: number,
  tW: number,
  tH: number,
  dx: number,
  candY: number,
  step: number,
): number {
  let sumT = 0;
  let sumN = 0;
  let sumTT = 0;
  let sumNN = 0;
  let sumTN = 0;
  let count = 0;

  const pData = prev.data;
  const nData = next.data;
  const pW = prev.width;
  const nW = next.width;

  for (let ty = 0; ty < tH; ty += step) {
    const pRow = (tY + ty) * pW + tX;
    const nRow = (candY + ty) * nW + (tX + dx);
    for (let tx = 0; tx < tW; tx += step) {
      const tv = pData[pRow + tx];
      const nv = nData[nRow + tx];
      sumT += tv;
      sumN += nv;
      sumTT += tv * tv;
      sumNN += nv * nv;
      sumTN += tv * nv;
      count++;
    }
  }

  if (count === 0) return -1;

  const num = count * sumTN - sumT * sumN;
  const varT = count * sumTT - sumT * sumT;
  const varN = count * sumNN - sumN * sumN;

  if (varT <= 1e-3 || varN <= 1e-3) return 0;

  return num / Math.sqrt(varT * varN);
}

/**
 * Matches two consecutive RGBA frames using downscaled grayscale
 * Normalized Cross-Correlation (NCC) to estimate vertical pan shift `dy`
 * and horizontal jitter `dx`.
 *
 * Coordinate convention:
 *   next(x + dx, y - dy) ≈ prev(x, y)
 * i.e. when the camera pans downward by `dy` pixels, content moves upward
 * in `next` by `dy` pixels.
 */
export function matchConsecutiveFrames(
  prev: RgbaFrame,
  next: RgbaFrame,
  options: MatchOptions = {},
): MatchResult {
  const maxShiftRatio = options.maxShiftRatio ?? 0.65;
  const analysisWidth = options.analysisWidth ?? 240;
  const maxDxPx = options.maxDxPx ?? Math.round(prev.width * 0.08);

  if (prev.width === 0 || prev.height === 0 || next.width === 0 || next.height === 0) {
    return { dx: 0, dy: 0, confidence: 0 };
  }

  const prevGray = toDownscaledGrayscale(prev, analysisWidth);
  const nextGray = toDownscaledGrayscale(next, analysisWidth);

  const aW = Math.min(prevGray.width, nextGray.width);
  const aH = Math.min(prevGray.height, nextGray.height);
  const scaleX = prevGray.width / prev.width;
  const scaleY = prevGray.height / prev.height;

  const maxDxScaled = Math.max(0, Math.min(Math.floor(aW * 0.25), Math.round(maxDxPx * scaleX)));
  const maxShiftScaled = Math.max(1, Math.min(aH - 8, Math.round(aH * maxShiftRatio)));

  const xMargin = Math.min(Math.floor(aW * 0.3), Math.max(maxDxScaled, Math.floor(aW * 0.05)));
  const tW = Math.max(8, aW - 2 * xMargin);
  const tH = Math.max(14, Math.min(Math.floor(aH * 0.24), aH - 4));

  // Position the template band in the LOWER portion of `prev` so large downward
  // pans (up to `maxShiftRatio`, e.g. 65% of frame height) remain visible inside
  // the top of `next` instead of scrolling off-frame.
  const bottomSafeTop = Math.max(0, aH - tH - Math.max(2, Math.floor(aH * 0.04)));
  const candidateTops = [
    bottomSafeTop,
    Math.max(0, bottomSafeTop - Math.floor(tH * 0.35)),
    Math.max(0, Math.floor(aH * 0.62 - tH / 2)),
    Math.max(0, Math.floor(aH * 0.5 - tH / 2)),
  ];

  let tY = bottomSafeTop;
  let bestVar = -1;

  for (const candY of candidateTops) {
    const clampedY = Math.max(0, Math.min(aH - tH, candY));
    const v = bandVariance(prevGray, xMargin, clampedY, tW, tH);
    // Prefer the lowest band that has clear receipt text texture (variance > 25);
    // only fall back to higher bands if the bottom band is blank paper.
    if (v >= 25) {
      tY = clampedY;
      bestVar = v;
      break;
    }
    if (v > bestVar) {
      bestVar = v;
      tY = clampedY;
    }
  }

  if (bestVar <= 1e-2) {
    // Frame band is essentially flat / blank.
    return { dx: 0, dy: 0, confidence: 0 };
  }

  // Search downward pans: content at `tY` in `prev` moves up to `candY = tY - dy` in `next`.
  const minCandY = Math.max(0, tY - maxShiftScaled);
  const maxCandY = Math.min(nextGray.height - tH, tY);

  if (minCandY > maxCandY) {
    return { dx: 0, dy: 0, confidence: 0 };
  }

  // Coarse search (step 2) keeping top peaks for fine refinement
  const topPeaks: Array<{ dx: number; y: number; score: number }> = [];
  const coarseStep = aW >= 100 && tH >= 24 ? 2 : 1;

  for (let candY = maxCandY; candY >= minCandY; candY -= coarseStep) {
    for (let dx = -maxDxScaled; dx <= maxDxScaled; dx += coarseStep) {
      const score = computeNcc(prevGray, nextGray, xMargin, tY, tW, tH, dx, candY, coarseStep);
      if (topPeaks.length < 3 || score > topPeaks[topPeaks.length - 1].score) {
        topPeaks.push({ dx, y: candY, score });
        topPeaks.sort((a, b) => b.score - a.score);
        if (topPeaks.length > 3) topPeaks.pop();
      }
    }
  }

  // Fine search (full resolution, step 1) around top coarse peaks
  let bestDx = 0;
  let bestY = tY;
  let bestScore = -1;

  const visited = new Set<number>();
  for (const peak of topPeaks) {
    const y0 = Math.max(minCandY, peak.y - coarseStep);
    const y1 = Math.min(maxCandY, peak.y + coarseStep);
    const x0 = Math.max(-maxDxScaled, peak.dx - coarseStep);
    const x1 = Math.min(maxDxScaled, peak.dx + coarseStep);

    for (let candY = y0; candY <= y1; candY++) {
      for (let dx = x0; dx <= x1; dx++) {
        const key = (candY << 12) ^ (dx + 2048);
        if (visited.has(key)) continue;
        visited.add(key);

        const score = computeNcc(prevGray, nextGray, xMargin, tY, tW, tH, dx, candY, 1);
        if (score > bestScore) {
          bestScore = score;
          bestDx = dx;
          bestY = candY;
        }
      }
    }
  }

  const dx = Math.round(bestDx / scaleX);
  const dy = Math.round((tY - bestY) / scaleY);
  const confidence = Math.max(-1, Math.min(1, bestScore));

  return { dx, dy, confidence };
}
