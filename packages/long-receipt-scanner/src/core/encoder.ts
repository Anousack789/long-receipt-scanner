import { encode as encodePng } from "fast-png";
import { encode as encodeJpeg } from "jpeg-js";
import type { OutputFormat } from "../types";

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Pure-JS chunked base64 encoder (safe for very large buffers in browsers).
 * Exported for testing browser-path parity with Node's `Buffer.toString("base64")`.
 */
export function uint8ToBase64Pure(bytes: Uint8Array): string {
  const len = bytes.length;
  const parts: string[] = [];
  // MUST be a multiple of 3 so chunk boundaries never split or duplicate a 3-byte triplet!
  const chunkSize = 30720; // 3 * 10240

  for (let offset = 0; offset < len; offset += chunkSize) {
    const end = Math.min(len, offset + chunkSize);
    let chunk = "";
    for (let i = offset; i < end; i += 3) {
      const a = bytes[i];
      const b = i + 1 < len ? bytes[i + 1] : 0;
      const c = i + 2 < len ? bytes[i + 2] : 0;
      const triplet = (a << 16) | (b << 8) | c;

      chunk +=
        BASE64_CHARS[(triplet >> 18) & 0x3f] +
        BASE64_CHARS[(triplet >> 12) & 0x3f] +
        (i + 1 < len ? BASE64_CHARS[(triplet >> 6) & 0x3f] : "=") +
        (i + 2 < len ? BASE64_CHARS[triplet & 0x3f] : "=");
    }
    parts.push(chunk);
  }

  return parts.join("");
}

function uint8ToBase64(bytes: Uint8Array): string {
  // Fast path in Node.js environments
  const maybeBuffer = (globalThis as { Buffer?: { from(b: Uint8Array): { toString(enc: string): string } } }).Buffer;
  if (maybeBuffer && typeof maybeBuffer.from === "function") {
    return maybeBuffer.from(bytes).toString("base64");
  }

  return uint8ToBase64Pure(bytes);
}

/**
 * Encodes raw RGBA pixels directly into PNG or JPEG using pure-JS encoders
 * (`fast-png` / `jpeg-js`). Bypasses browser `<canvas>` maximum height limits,
 * making ultra-long receipts safe on iOS Safari and mobile devices.
 */
export async function encodeRgbaImage(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  format: OutputFormat,
  quality = 0.9,
): Promise<{ blob: Blob; dataUrl: string }> {
  if (width <= 0 || height <= 0) {
    throw new Error(`Invalid image dimensions: ${width}x${height}`);
  }
  const expectedLength = width * height * 4;
  if (data.length !== expectedLength) {
    throw new Error(
      `Invalid RGBA buffer length: expected ${expectedLength}, got ${data.length}`,
    );
  }

  let encodedBytes: Uint8Array;
  let mimeType: string;

  if (format === "png") {
    const pngBytes = encodePng({
      width,
      height,
      data,
      channels: 4,
      depth: 8,
    });
    encodedBytes = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
    mimeType = "image/png";
  } else if (format === "jpeg") {
    const clampedQuality = Math.max(0.01, Math.min(1, quality));
    const jpegResult = encodeJpeg(
      { data, width, height },
      Math.round(clampedQuality * 100),
    );
    encodedBytes =
      jpegResult.data instanceof Uint8Array
        ? jpegResult.data
        : new Uint8Array(jpegResult.data);
    mimeType = "image/jpeg";
  } else {
    throw new Error(`Unsupported output format: ${String(format)}`);
  }

  // Copy into a dedicated ArrayBuffer for strict BlobPart compatibility
  const blobBuffer = new ArrayBuffer(encodedBytes.byteLength);
  new Uint8Array(blobBuffer).set(encodedBytes);
  const blob = new Blob([blobBuffer], { type: mimeType });

  const base64 = uint8ToBase64(encodedBytes);
  const dataUrl = `data:${mimeType};base64,${base64}`;

  return { blob, dataUrl };
}
