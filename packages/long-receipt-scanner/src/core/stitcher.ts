import type {
  OutputFormat,
  RgbaFrame,
  StitchOptions,
  StitchProgress,
  StitchResult,
} from "../types";
import { encodeRgbaImage } from "./encoder";
import { enhanceReceiptRgba } from "./enhance";
import { matchConsecutiveFrames } from "./matcher";

interface ResolvedStitchOptions {
  format: OutputFormat;
  quality: number;
  outputWidth: number;
  enhance: boolean;
  minShiftPx: number;
  maxShiftRatio: number;
  minConfidence: number;
  blendHeight: number;
  onProgress?: (progress: StitchProgress) => void;
}

function resizeFrameWidthBilinear(frame: RgbaFrame, targetWidth: number): RgbaFrame {
  if (frame.width === targetWidth || targetWidth <= 0) {
    return frame;
  }

  const srcW = frame.width;
  const srcH = frame.height;
  const dstW = Math.round(targetWidth);
  const scale = dstW / srcW;
  const dstH = Math.max(1, Math.round(srcH * scale));
  const src = frame.data;
  const dst = new Uint8ClampedArray(dstW * dstH * 4);

  const xRatio = (srcW - 1) / Math.max(1, dstW - 1);
  const yRatio = (srcH - 1) / Math.max(1, dstH - 1);

  for (let y = 0; y < dstH; y++) {
    const sy = y * yRatio;
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const wy = sy - y0;
    const invWy = 1 - wy;
    const row0 = y0 * srcW;
    const row1 = y1 * srcW;
    const dstRow = y * dstW;

    for (let x = 0; x < dstW; x++) {
      const sx = x * xRatio;
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const wx = sx - x0;
      const invWx = 1 - wx;

      const p00 = (row0 + x0) * 4;
      const p10 = (row0 + x1) * 4;
      const p01 = (row1 + x0) * 4;
      const p11 = (row1 + x1) * 4;
      const dp = (dstRow + x) * 4;

      const w00 = invWx * invWy;
      const w10 = wx * invWy;
      const w01 = invWx * wy;
      const w11 = wx * wy;

      dst[dp] = Math.round(src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11);
      dst[dp + 1] = Math.round(
        src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11,
      );
      dst[dp + 2] = Math.round(
        src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11,
      );
      dst[dp + 3] = Math.round(
        src[p00 + 3] * w00 + src[p10 + 3] * w10 + src[p01 + 3] * w01 + src[p11 + 3] * w11,
      );
    }
  }

  return {
    data: dst,
    width: dstW,
    height: dstH,
    timestampMs: frame.timestampMs,
  };
}

/**
 * Aligns a frame horizontally by shifting sampling by `dx` pixels so jitter
 * is compensated relative to the previous frame:
 *   aligned(x, y) = frame(clamp(x + dx), y)
 */
function shiftFrameHorizontally(frame: RgbaFrame, dx: number): RgbaFrame {
  if (dx === 0) return frame;

  const { width, height, data } = frame;
  const out = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let sx = x + dx;
      if (sx < 0) sx = 0;
      else if (sx >= width) sx = width - 1;

      const sp = (row + sx) * 4;
      const dp = (row + x) * 4;
      out[dp] = data[sp];
      out[dp + 1] = data[sp + 1];
      out[dp + 2] = data[sp + 2];
      out[dp + 3] = data[sp + 3];
    }
  }

  return {
    data: out,
    width,
    height,
    timestampMs: frame.timestampMs,
  };
}

export class ReceiptStitcher {
  private readonly options: ResolvedStitchOptions;
  private startTimeMs: number | null = null;
  private width = 0;
  private totalHeight = 0;
  private framesProcessed = 0;
  private framesAccepted = 0;
  private status: StitchProgress["status"] = "idle";
  private lastMessage: string | undefined;
  private prevFrame: RgbaFrame | null = null;

  /**
   * Stitched strips stored as row-aligned RGBA buffers so appending a new frame
   * never reallocates or copies the entire receipt height.
   */
  private strips: Uint8ClampedArray[] = [];

  constructor(options: StitchOptions = {}) {
    this.options = {
      format: options.format ?? "png",
      quality: options.quality ?? 0.9,
      outputWidth: options.outputWidth ?? 800,
      enhance: options.enhance ?? false,
      minShiftPx: options.minShiftPx ?? 12,
      maxShiftRatio: options.maxShiftRatio ?? 0.65,
      minConfidence: options.minConfidence ?? 0.35,
      blendHeight: options.blendHeight ?? 16,
      onProgress: options.onProgress,
    };
  }

  addFrame(rawFrame: RgbaFrame): StitchProgress {
    if (this.startTimeMs === null) {
      this.startTimeMs = Date.now();
    }

    this.framesProcessed++;
    const frame =
      rawFrame.width !== this.options.outputWidth
        ? resizeFrameWidthBilinear(rawFrame, this.options.outputWidth)
        : rawFrame;

    // First accepted frame initializes the stitched receipt
    if (!this.prevFrame) {
      const copy = new Uint8ClampedArray(frame.data);
      this.width = frame.width;
      this.totalHeight = frame.height;
      this.strips = [copy];
      this.prevFrame = {
        data: new Uint8ClampedArray(copy),
        width: frame.width,
        height: frame.height,
        timestampMs: frame.timestampMs,
      };
      this.framesAccepted = 1;
      this.status = "ready";
      this.lastMessage = "First frame captured. Pan slowly downward.";
      return this.emitProgress();
    }

    // Match new frame against previous accepted frame
    const match = matchConsecutiveFrames(this.prevFrame, frame, {
      maxShiftRatio: this.options.maxShiftRatio,
    });

    const maxAllowedDy = Math.floor(frame.height * this.options.maxShiftRatio);

    if (match.dy > maxAllowedDy || match.confidence < this.options.minConfidence) {
      this.status = "too_fast";
      this.lastMessage =
        match.dy > maxAllowedDy
          ? "Too fast - slow down"
          : "Low overlap confidence - hold steady and slow down";
      return this.emitProgress();
    }

    if (match.dy < this.options.minShiftPx) {
      this.status = this.framesAccepted > 1 ? "panning" : "ready";
      this.lastMessage = "Move camera slowly downward";
      return this.emitProgress();
    }

    // Align horizontally to compensate hand jitter and prevent drift
    const aligned = shiftFrameHorizontally(frame, match.dx);
    const dy = Math.min(match.dy, aligned.height);
    const rowBytes = this.width * 4;

    // Compute overlap start row inside the new frame
    const newStartY = Math.max(0, this.prevFrame.height - dy);
    const blend = Math.min(
      this.options.blendHeight,
      dy,
      newStartY,
      this.prevFrame.height,
    );

    // Blend seam directly into the tail of existing strips
    if (blend > 0 && this.strips.length > 0) {
      this.blendTail(aligned.data, newStartY - blend, blend);
    }

    // Append brand-new rows below the overlap seam
    const appendStartByte = newStartY * rowBytes;
    const appendEndByte = Math.min(aligned.data.length, (newStartY + dy) * rowBytes);
    const appendedRowCount = Math.floor((appendEndByte - appendStartByte) / rowBytes);

    if (appendedRowCount > 0) {
      const strip = new Uint8ClampedArray(appendedRowCount * rowBytes);
      strip.set(aligned.data.subarray(appendStartByte, appendStartByte + appendedRowCount * rowBytes));
      this.strips.push(strip);
      this.totalHeight += appendedRowCount;
    }

    this.prevFrame = aligned;
    this.framesAccepted++;
    this.status = "panning";
    this.lastMessage = `Stitched frame ${this.framesAccepted} (+${appendedRowCount}px)`;
    return this.emitProgress();
  }

  /**
   * Linearly alpha-blends the bottom `blend` rows of the existing stitched buffer
   * with the corresponding overlapping rows from `nextData`.
   */
  private blendTail(nextData: Uint8ClampedArray, nextStartY: number, blend: number): void {
    const rowBytes = this.width * 4;
    let remainingRows = blend;
    let blendRowIdx = blend - 1; // 0 = top of blend (mostly prev), blend-1 = bottom (mostly next)

    for (let s = this.strips.length - 1; s >= 0 && remainingRows > 0; s--) {
      const strip = this.strips[s];
      const stripRows = Math.floor(strip.length / rowBytes);
      const rowsToBlend = Math.min(remainingRows, stripRows);

      for (let i = 0; i < rowsToBlend; i++) {
        const dstRow = stripRows - 1 - i;
        const dstOffset = dstRow * rowBytes;
        const srcOffset = (nextStartY + blendRowIdx) * rowBytes;
        const alpha = (blendRowIdx + 1) / (blend + 1);
        const invAlpha = 1 - alpha;

        for (let b = 0; b < rowBytes; b += 4) {
          strip[dstOffset + b] = Math.round(
            strip[dstOffset + b] * invAlpha + nextData[srcOffset + b] * alpha,
          );
          strip[dstOffset + b + 1] = Math.round(
            strip[dstOffset + b + 1] * invAlpha + nextData[srcOffset + b + 1] * alpha,
          );
          strip[dstOffset + b + 2] = Math.round(
            strip[dstOffset + b + 2] * invAlpha + nextData[srcOffset + b + 2] * alpha,
          );
          strip[dstOffset + b + 3] = 255;
        }

        blendRowIdx--;
        remainingRows--;
      }
    }
  }

  getProgress(): StitchProgress {
    return {
      status: this.status,
      framesProcessed: this.framesProcessed,
      framesAccepted: this.framesAccepted,
      currentHeight: this.totalHeight,
      message: this.lastMessage,
    };
  }

  getCurrentDimensions(): { width: number; height: number } {
    return {
      width: this.width,
      height: this.totalHeight,
    };
  }

  async finalize(): Promise<StitchResult> {
    if (this.totalHeight === 0 || this.width === 0 || this.strips.length === 0) {
      throw new Error("Cannot finalize: no frames have been accepted.");
    }

    this.status = "processing";
    this.lastMessage = "Encoding stitched receipt...";
    this.emitProgress();

    const rowBytes = this.width * 4;
    const combined = new Uint8ClampedArray(this.totalHeight * rowBytes);
    let offset = 0;
    for (const strip of this.strips) {
      combined.set(strip, offset);
      offset += strip.length;
    }

    const pixels = this.options.enhance
      ? enhanceReceiptRgba(combined, this.width, this.heightOrTotal())
      : combined;

    const { blob, dataUrl } = await encodeRgbaImage(
      pixels,
      this.width,
      this.totalHeight,
      this.options.format,
      this.options.quality,
    );

    const durationMs =
      this.startTimeMs !== null ? Math.max(0, Date.now() - this.startTimeMs) : 0;

    this.status = "done";
    this.lastMessage = `Done (${this.width}×${this.totalHeight}px)`;
    this.emitProgress();

    return {
      blob,
      dataUrl,
      width: this.width,
      height: this.totalHeight,
      format: this.options.format,
      frameCount: this.framesAccepted,
      durationMs,
    };
  }

  reset(): void {
    this.startTimeMs = null;
    this.width = 0;
    this.totalHeight = 0;
    this.framesProcessed = 0;
    this.framesAccepted = 0;
    this.status = "idle";
    this.lastMessage = undefined;
    this.prevFrame = null;
    this.strips = [];
  }

  private heightOrTotal(): number {
    return this.totalHeight;
  }

  private emitProgress(): StitchProgress {
    const progress = this.getProgress();
    this.options.onProgress?.(progress);
    return progress;
  }
}

/**
 * Convenience helper to stitch an array of RGBA frames in one call.
 */
export async function stitchFrames(
  frames: RgbaFrame[],
  options: StitchOptions = {},
): Promise<StitchResult> {
  const stitcher = new ReceiptStitcher(options);
  for (const frame of frames) {
    stitcher.addFrame(frame);
  }
  return stitcher.finalize();
}
