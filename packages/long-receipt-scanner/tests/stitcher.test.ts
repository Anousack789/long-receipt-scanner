import { describe, expect, it } from "vitest";
import { matchConsecutiveFrames } from "../src/core/matcher";
import { ReceiptStitcher, stitchFrames } from "../src/core/stitcher";
import type { RgbaFrame } from "../src/types";

/**
 * Deterministic PRNG so synthetic receipt lines are unique at every Y position
 * and tests are 100% reproducible.
 */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateSyntheticReceipt(width: number, height: number): RgbaFrame {
  const data = new Uint8ClampedArray(width * height * 4);
  const rand = mulberry32(42);

  // Off-white thermal paper base
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 248;
    data[i + 1] = 246;
    data[i + 2] = 241;
    data[i + 3] = 255;
  }

  const drawRect = (x0: number, y0: number, w: number, h: number, shade: number) => {
    const xEnd = Math.min(width, Math.max(0, Math.round(x0 + w)));
    const yEnd = Math.min(height, Math.max(0, Math.round(y0 + h)));
    const xs = Math.max(0, Math.round(x0));
    const ys = Math.max(0, Math.round(y0));
    for (let y = ys; y < yEnd; y++) {
      for (let x = xs; x < xEnd; x++) {
        const p = (y * width + x) * 4;
        data[p] = shade;
        data[p + 1] = shade;
        data[p + 2] = shade;
        data[p + 3] = 255;
      }
    }
  };

  // Distinct store header block
  drawRect(Math.round(width * 0.2), 30, Math.round(width * 0.6), 36, 20);
  drawRect(Math.round(width * 0.3), 76, Math.round(width * 0.4), 14, 50);

  // Unique line-item rows (left pseudo-text + right pseudo-price)
  const lineSpacing = 44;
  for (let y = 130; y < height - 260; y += lineSpacing) {
    // Divider line periodically
    if (rand() < 0.14) {
      drawRect(24, y + 6, width - 48, 3, 90);
      continue;
    }

    // Left text words with unique lengths/positions per row
    let cx = 24 + Math.floor(rand() * 20);
    const leftLimit = Math.floor(width * 0.68);
    while (cx < leftLimit) {
      const wordW = 10 + Math.floor(rand() * 34);
      const wordH = 12 + Math.floor(rand() * 6);
      drawRect(cx, y, Math.min(wordW, leftLimit - cx), wordH, 25 + Math.floor(rand() * 35));
      cx += wordW + 8 + Math.floor(rand() * 14);
    }

    // Right price block with unique width
    const priceW = 36 + Math.floor(rand() * 38);
    drawRect(width - 28 - priceW, y, priceW, 14, 15);
  }

  // Bottom barcode section
  const barcodeTop = height - 200;
  let bx = Math.round(width * 0.15);
  const bxEnd = Math.round(width * 0.85);
  while (bx < bxEnd) {
    const barW = 2 + Math.floor(rand() * 7);
    const gapW = 3 + Math.floor(rand() * 6);
    drawRect(bx, barcodeTop, Math.min(barW, bxEnd - bx), 120, 12);
    bx += barW + gapW;
  }

  return { data, width, height };
}

function cropFrameWithJitter(
  receipt: RgbaFrame,
  topY: number,
  frameHeight: number,
  jitterX: number,
): RgbaFrame {
  const { width, height, data } = receipt;
  const out = new Uint8ClampedArray(width * frameHeight * 4);

  for (let y = 0; y < frameHeight; y++) {
    const sy = Math.max(0, Math.min(height - 1, topY + y));
    for (let x = 0; x < width; x++) {
      // Positive jitterX means camera moved right, so receipt shifts left in frame
      const sx = x + jitterX;
      const dp = (y * width + x) * 4;
      if (sx < 0 || sx >= width) {
        out[dp] = 248;
        out[dp + 1] = 246;
        out[dp + 2] = 241;
        out[dp + 3] = 255;
      } else {
        const sp = (sy * width + sx) * 4;
        out[dp] = data[sp];
        out[dp + 1] = data[sp + 1];
        out[dp + 2] = data[sp + 2];
        out[dp + 3] = data[sp + 3];
      }
    }
  }

  return { data: out, width, height: frameHeight };
}

describe("matchConsecutiveFrames", () => {
  it("recovers vertical pan shift and horizontal jitter accurately", () => {
    const receipt = generateSyntheticReceipt(400, 1600);
    const prev = cropFrameWithJitter(receipt, 200, 600, 0);
    const next = cropFrameWithJitter(receipt, 320, 600, 8);

    const match = matchConsecutiveFrames(prev, next);
    expect(Math.abs(match.dy - 120)).toBeLessThanOrEqual(6);
    expect(Math.abs(match.dx + 8)).toBeLessThanOrEqual(6);
    expect(match.confidence).toBeGreaterThan(0.8);
  });

  it("reports near-zero shift for duplicate frames", () => {
    const receipt = generateSyntheticReceipt(400, 1200);
    const frame = cropFrameWithJitter(receipt, 100, 600, 0);

    const match = matchConsecutiveFrames(frame, frame);
    expect(match.dy).toBe(0);
    expect(match.dx).toBe(0);
    expect(match.confidence).toBeGreaterThan(0.99);
  });
});

describe("ReceiptStitcher & stitchFrames", () => {
  it("stitches overlapping jittered panning frames within tolerance of ground truth height", async () => {
    const receiptWidth = 400;
    const receiptHeight = 2400;
    const frameHeight = 600;
    const step = 120;
    const jitters = [0, 5, -4, 6, -3, 4, -5, 2, -2, 4, -4, 3, -3, 5, -2, 0];

    const receipt = generateSyntheticReceipt(receiptWidth, receiptHeight);
    const frames: RgbaFrame[] = [];
    let y = 0;
    let i = 0;
    while (y + frameHeight <= receiptHeight) {
      frames.push(cropFrameWithJitter(receipt, y, frameHeight, jitters[i % jitters.length]));
      y += step;
      i++;
    }

    const result = await stitchFrames(frames, {
      outputWidth: receiptWidth,
      format: "png",
    });

    expect(result.width).toBe(receiptWidth);
    expect(Math.abs(result.height - receiptHeight)).toBeLessThanOrEqual(45);
    expect(result.format).toBe("png");
    expect(result.frameCount).toBe(frames.length);

    // Check PNG magic bytes
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect(bytes[0]).toBe(0x89);
    expect(bytes[1]).toBe(0x50);
    expect(bytes[2]).toBe(0x4e);
    expect(bytes[3]).toBe(0x47);
  });

  it("skips duplicate frames without inflating height", async () => {
    const receipt = generateSyntheticReceipt(400, 1200);
    const frame0 = cropFrameWithJitter(receipt, 0, 600, 0);
    const frame1 = cropFrameWithJitter(receipt, 120, 600, 0);

    const stitcher = new ReceiptStitcher({
      outputWidth: 400,
      format: "jpeg",
      quality: 0.9,
    });

    stitcher.addFrame(frame0);
    stitcher.addFrame(frame0); // duplicate
    stitcher.addFrame(frame0); // duplicate
    const hBefore = stitcher.getCurrentDimensions().height;
    expect(hBefore).toBe(600);

    stitcher.addFrame(frame1);
    stitcher.addFrame(frame1); // duplicate
    const progress = stitcher.getProgress();
    expect(progress.framesProcessed).toBe(5);
    expect(progress.framesAccepted).toBe(2);

    const result = await stitcher.finalize();
    expect(Math.abs(result.height - 720)).toBeLessThanOrEqual(10);

    // Check JPEG magic bytes
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
    expect(bytes[2]).toBe(0xff);
  });

  it("supports enhance: true for crisp high-contrast PNG output", async () => {
    const receipt = generateSyntheticReceipt(400, 1200);
    const frames = [
      cropFrameWithJitter(receipt, 0, 600, 0),
      cropFrameWithJitter(receipt, 150, 600, 0),
      cropFrameWithJitter(receipt, 300, 600, 0),
    ];

    const result = await stitchFrames(frames, {
      outputWidth: 400,
      format: "png",
      enhance: true,
    });

    expect(result.width).toBe(400);
    expect(Math.abs(result.height - 900)).toBeLessThanOrEqual(20);
    expect(result.dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(result.blob.size).toBeGreaterThan(1000);
  });

  it("accurately stitches large downward steps (55% of frame height / 45% overlap) with jitter", async () => {
    const receiptWidth = 800;
    const receiptHeight = 2947;
    const frameHeight = 544;
    const step = Math.round(frameHeight * 0.55); // 299px = 45% overlap
    const jitters = [0, 10, -8, 12, -10, 8, -12, 6, -6, 9, -7, 0];

    const receipt = generateSyntheticReceipt(receiptWidth, receiptHeight);
    const frames: RgbaFrame[] = [];
    let y = 0;
    let i = 0;
    while (y < receiptHeight) {
      const isLast = y + frameHeight >= receiptHeight;
      const captureY = isLast ? receiptHeight - frameHeight : y;
      frames.push(cropFrameWithJitter(receipt, captureY, frameHeight, jitters[i % jitters.length]));
      if (isLast) break;
      y += step;
      i++;
    }

    const result = await stitchFrames(frames, {
      outputWidth: receiptWidth,
      format: "png",
    });

    expect(result.width).toBe(receiptWidth);
    // Final clamped frame shifts only 11px (< minShiftPx=12), so at most 1 trailing frame is skipped
    expect(result.frameCount).toBeGreaterThanOrEqual(frames.length - 1);
    // Must stay within ±2% of ground truth height (no skipped mid-pan frames!)
    expect(Math.abs(result.height - receiptHeight)).toBeLessThanOrEqual(60);
  });
});
