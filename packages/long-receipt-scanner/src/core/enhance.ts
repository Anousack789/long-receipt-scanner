/**
 * Enhances a stitched receipt image for crisp readability:
 * 1. Converts RGBA to grayscale luminance.
 * 2. Applies percentile contrast stretching (2nd–98th percentile).
 * 3. Applies mild 3x3 sharpening to crisp up thermal receipt text.
 */
export function enhanceReceiptRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const pixelCount = width * height;
  if (pixelCount === 0 || data.length < pixelCount * 4) {
    return new Uint8ClampedArray(data);
  }

  const gray = new Uint8Array(pixelCount);
  const histogram = new Uint32Array(256);

  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    const lum = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
    const clamped = lum < 0 ? 0 : lum > 255 ? 255 : lum;
    gray[i] = clamped;
    histogram[clamped]++;
  }

  // Percentile stretch (2nd to 98th percentile)
  const lowTarget = Math.floor(pixelCount * 0.02);
  const highTarget = Math.floor(pixelCount * 0.98);

  let cumulative = 0;
  let low = 0;
  for (let i = 0; i < 256; i++) {
    cumulative += histogram[i];
    if (cumulative >= lowTarget) {
      low = i;
      break;
    }
  }

  cumulative = 0;
  let high = 255;
  for (let i = 0; i < 256; i++) {
    cumulative += histogram[i];
    if (cumulative >= highTarget) {
      high = i;
      break;
    }
  }

  const range = high - low;
  const stretched = new Uint8Array(pixelCount);

  if (range > 4) {
    const invRange = 255 / range;
    for (let i = 0; i < pixelCount; i++) {
      const v = (gray[i] - low) * invRange;
      stretched[i] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    }
  } else {
    stretched.set(gray);
  }

  // Mild unsharp-style 3x3 sharpening kernel
  const out = new Uint8ClampedArray(pixelCount * 4);
  const amount = 0.35;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    const isBorderY = y === 0 || y === height - 1;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      let val = stretched[idx];

      if (!isBorderY && x > 0 && x < width - 1) {
        const neighbors =
          stretched[idx - 1] +
          stretched[idx + 1] +
          stretched[idx - width] +
          stretched[idx + width];
        const sharp = val * (1 + 4 * amount) - neighbors * amount;
        val = sharp < 0 ? 0 : sharp > 255 ? 255 : Math.round(sharp);
      }

      const p = idx * 4;
      out[p] = val;
      out[p + 1] = val;
      out[p + 2] = val;
      out[p + 3] = 255;
    }
  }

  return out;
}
