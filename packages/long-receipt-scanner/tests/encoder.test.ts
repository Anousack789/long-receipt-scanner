import { describe, expect, it } from "vitest";
import { encodeRgbaImage, uint8ToBase64Pure } from "../src/core/encoder";
import { enhanceReceiptRgba } from "../src/core/enhance";

function createTestReceiptPatch(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      // Warm off-white thermal paper background with subtle tinted ink lines
      let r = 240;
      let g = 236;
      let b = 228;
      if (y % 18 >= 4 && y % 18 <= 10 && x >= 16 && x < width - 16) {
        if ((x * 7 + y * 13) % 5 < 2) {
          r = 45;
          g = 48;
          b = 62;
        }
      }
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  }
  return data;
}

describe("encodeRgbaImage", () => {
  it("encodes RGBA pixels to valid PNG with PNG magic bytes", async () => {
    const width = 64;
    const height = 96;
    const data = createTestReceiptPatch(width, height);

    const result = await encodeRgbaImage(data, width, height, "png");
    expect(result.blob.type).toBe("image/png");
    expect(result.dataUrl.startsWith("data:image/png;base64,")).toBe(true);

    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect(bytes[0]).toBe(0x89);
    expect(bytes[1]).toBe(0x50); // P
    expect(bytes[2]).toBe(0x4e); // N
    expect(bytes[3]).toBe(0x47); // G
  });

  it("encodes RGBA pixels to valid JPEG with JPEG magic bytes", async () => {
    const width = 64;
    const height = 96;
    const data = createTestReceiptPatch(width, height);

    const result = await encodeRgbaImage(data, width, height, "jpeg", 0.85);
    expect(result.blob.type).toBe("image/jpeg");
    expect(result.dataUrl.startsWith("data:image/jpeg;base64,")).toBe(true);

    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
    expect(bytes[2]).toBe(0xff);
  });

  it("throws on invalid buffer length or dimensions", async () => {
    await expect(
      encodeRgbaImage(new Uint8ClampedArray(10), 10, 10, "png"),
    ).rejects.toThrow(/Invalid RGBA buffer length/);

    await expect(
      encodeRgbaImage(new Uint8ClampedArray(0), 0, 10, "png"),
    ).rejects.toThrow(/Invalid image dimensions/);
  });

  it("pure-JS base64 encoder matches Node Buffer across >100KB chunk boundaries", () => {
    for (const size of [30719, 30720, 30721, 32768, 100003]) {
      const buf = new Uint8Array(size);
      for (let i = 0; i < size; i++) {
        buf[i] = (i * 31 + 17) & 0xff;
      }
      const pure = uint8ToBase64Pure(buf);
      const expected = Buffer.from(buf).toString("base64");
      expect(pure).toBe(expected);
    }
  });
});

describe("enhanceReceiptRgba", () => {
  it("produces high-contrast grayscale RGBA output", () => {
    const width = 80;
    const height = 80;
    const raw = createTestReceiptPatch(width, height);

    const enhanced = enhanceReceiptRgba(raw, width, height);
    expect(enhanced.length).toBe(raw.length);

    let minVal = 255;
    let maxVal = 0;

    for (let i = 0; i < enhanced.length; i += 4) {
      expect(enhanced[i]).toBe(enhanced[i + 1]);
      expect(enhanced[i + 1]).toBe(enhanced[i + 2]);
      expect(enhanced[i + 3]).toBe(255);
      if (enhanced[i] < minVal) minVal = enhanced[i];
      if (enhanced[i] > maxVal) maxVal = enhanced[i];
    }

    // Contrast stretch should push dark ink near 0 and paper near 255
    expect(maxVal - minVal).toBeGreaterThan(220);
  });
});
