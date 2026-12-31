# long-receipt-scanner

[![npm version](https://img.shields.io/npm/v/long-receipt-scanner.svg)](https://www.npmjs.com/package/long-receipt-scanner)
[![npm downloads](https://img.shields.io/npm/dm/long-receipt-scanner.svg)](https://www.npmjs.com/package/long-receipt-scanner)
[![bundle size](https://img.shields.io/bundlephobia/minzip/long-receipt-scanner)](https://bundlephobia.com/package/long-receipt-scanner)
[![GitHub stars](https://img.shields.io/github/stars/Anousack789/long-receipt-scanner?style=social)](https://github.com/Anousack789/long-receipt-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/Anousack789/long-receipt-scanner/blob/main/packages/long-receipt-scanner/package.json)

A lightweight, **client-side** TypeScript library & headless React/Next.js SDK for scanning **very long thermal receipts** from a **live mobile camera** or a **panning video** and returning a single crisp **PNG** or **JPEG** image.

- **Zero heavy WASM/OpenCV bloat** (~29 KB ESM core) — pure TypeScript vertical strip matching (NCC) with horizontal hand-jitter compensation and seam feathering.
- **Bypasses iOS Safari `<canvas>` height limits** — encodes raw RGBA pixels directly with pure-JS `fast-png` and `jpeg-js`.
- **Headless-first** — build **any custom UI** you want (Tailwind, shadcn/ui, MUI, Chakra, custom fullscreen camera, etc.) using `useReceiptScanner` or the core functions, or drop in `<ReceiptScanner />` for instant prototyping.
- **Next.js App Router ready** — `"use client"` React entry, SSR-safe, works with Webpack & Turbopack.

---

## Choose Your Integration Level

| Level | Import | Best For | UI Control |
| :--- | :--- | :--- | :--- |
| **1. Headless Hook (Recommended)** | `useReceiptScanner` from `long-receipt-scanner/react` | Production apps with custom design systems (Tailwind, shadcn/ui, MUI, custom overlays, i18n) | **100% custom UI** |
| **2. Core API (Framework-Agnostic)** | `stitchReceiptVideo`, `ReceiptStitcher`, `stitchFrames` from `long-receipt-scanner` | Custom camera/canvas pipelines, non-React apps, or pure video-to-image utilities | **100% custom UI** |
| **3. Drop-in Component** | `<ReceiptScanner />` from `long-receipt-scanner/react` | Quick prototyping or internal tools with zero styling setup | Ready-made UI (`className` prop) |

---

## Installation

```bash
pnpm add long-receipt-scanner
# or
npm install long-receipt-scanner
```

> `react >= 18` is an optional peer dependency — only needed if you import from `long-receipt-scanner/react`.

### Next.js Setup

If you consume this package from a monorepo workspace or local path, add it to `next.config.ts`:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["long-receipt-scanner"],
};

export default nextConfig;
```

Always add `"use client";` at the top of any component using `useReceiptScanner`, `<ReceiptScanner />`, or `stitchReceiptVideo` in Next.js App Router.

---

## Custom UI Recipes (Headless)

### Recipe 1: Custom Live Camera UI with `useReceiptScanner`

`useReceiptScanner` manages the camera stream, frame capture loop, stitching, encoding, and cleanup on unmount — while leaving **100% of the markup and styling to you**.

```tsx
"use client";

import { useState } from "react";
import { useReceiptScanner, type ScanStatus } from "long-receipt-scanner/react";

const STATUS_LABELS: Record<ScanStatus, string> = {
  idle: "Ready to open camera",
  initializing: "Starting camera...",
  ready: "Align top of receipt and press Start",
  panning: "Scanning — pan slowly downward",
  too_fast: "Too fast! Slow down",
  processing: "Generating image...",
  done: "Scan complete",
  error: "Something went wrong",
};

export function CustomCameraReceiptScanner({
  onUploaded,
}: {
  onUploaded?: (imageBlob: Blob) => void;
}) {
  const [isRecording, setIsRecording] = useState(false);

  const {
    state,
    videoRef,
    startCamera,
    stopCamera,
    startScan,
    finishScan,
    reset,
  } = useReceiptScanner({
    format: "jpeg",       // "png" | "jpeg"
    quality: 0.9,         // JPEG quality (0..1)
    outputWidth: 800,     // 800px is crisp for OCR & memory-safe on iOS Safari
    enhance: true,        // Grayscale + contrast boost for thermal receipts
    facingMode: "environment",
    captureIntervalMs: 200,
    maxHeight: 24_000,
  });

  const handleStart = async () => {
    await startScan(); // Opens camera automatically if not already active
    setIsRecording(true);
  };

  const handleFinish = async () => {
    setIsRecording(false);
    const result = await finishScan();
    if (result) {
      // Send result.blob to your backend / OCR API or preview result.dataUrl
      onUploaded?.(result.blob);
    }
  };

  const handleReset = () => {
    setIsRecording(false);
    reset();
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      {/* Custom Camera Viewport — style however you want */}
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-black">
        {/* REQUIRED: bind videoRef with muted + playsInline + autoPlay for iOS Safari */}
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className="h-full w-full object-cover"
        />

        {/* Your custom overlay & real-time feedback badge */}
        <div className="pointer-events-none absolute inset-x-4 top-4 flex items-center justify-between">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              state.status === "too_fast"
                ? "bg-red-600 text-white"
                : "bg-black/70 text-white"
            }`}
          >
            {STATUS_LABELS[state.status]}
          </span>
          <span className="rounded-full bg-black/70 px-3 py-1 font-mono text-xs text-white">
            {state.progress.currentHeight}px
          </span>
        </div>
      </div>

      {/* Your custom buttons */}
      <div className="flex gap-2">
        {!state.isCameraActive ? (
          <button onClick={() => startCamera()}>Open Camera</button>
        ) : (
          <button onClick={stopCamera}>Close Camera</button>
        )}

        {!isRecording ? (
          <button onClick={handleStart}>Start Scanning</button>
        ) : (
          <button onClick={handleFinish}>Finish &amp; Export</button>
        )}

        <button onClick={handleReset}>Reset</button>
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      {state.result && (
        <div>
          <p className="text-xs text-gray-500">
            {state.result.width} × {state.result.height}px ·{" "}
            {(state.result.blob.size / 1024).toFixed(1)} KB
          </p>
          <img
            src={state.result.dataUrl}
            alt="Scanned receipt"
            className="mt-2 w-full rounded-lg border"
          />
        </div>
      )}
    </div>
  );
}
```

> **Important for iOS Safari:** Always keep `muted`, `playsInline`, and `autoPlay` on your `<video ref={videoRef} />` element, and serve over **HTTPS** (or `localhost` during development).

---

### Recipe 2: Custom Video File Upload UI (with Progress & Cancel)

Use `stitchReceiptVideo` directly when you want a custom file dropzone, progress bar, and cancel button:

```tsx
"use client";

import { useRef, useState } from "react";
import {
  stitchReceiptVideo,
  type StitchProgress,
  type StitchResult,
} from "long-receipt-scanner";

export function CustomVideoReceiptUploader() {
  const [progress, setProgress] = useState<StitchProgress | null>(null);
  const [result, setResult] = useState<StitchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleFileChange = async (file: File) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setResult(null);

    try {
      const stitched = await stitchReceiptVideo(file, {
        format: "png",
        outputWidth: 800,
        enhance: true,
        fps: 4,
        maxFrames: 300,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      setResult(stitched);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to stitch video");
    }
  };

  return (
    <div>
      <input
        type="file"
        accept="video/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileChange(file);
        }}
      />

      {progress && progress.status !== "done" && (
        <div>
          <p>
            {Math.round((progress.progress ?? 0) * 100)}% —{" "}
            {progress.currentHeight}px ({progress.framesAccepted} frames)
          </p>
          <button onClick={() => abortRef.current?.abort()}>Cancel</button>
        </div>
      )}

      {error && <p>{error}</p>}
      {result && <img src={result.dataUrl} alt="Stitched receipt" />}
    </div>
  );
}
```

---

### Recipe 3: Uploading the Result (`Blob`) to Your Backend / OCR API

`result.blob` is a standard `Blob` (`image/png` or `image/jpeg`), ready to upload via `FormData`:

```ts
async function uploadReceipt(result: StitchResult) {
  const ext = result.format === "jpeg" ? "jpg" : "png";
  const file = new File([result.blob], `receipt.${ext}`, {
    type: result.blob.type,
  });

  const formData = new FormData();
  formData.append("receipt", file);

  const res = await fetch("/api/receipts/ocr", {
    method: "POST",
    body: formData,
  });

  return res.json();
}
```

---

### Recipe 4: Low-Level Frame Pipeline (`ReceiptStitcher` / `stitchFrames`)

If you already capture frames from a custom `<canvas>`, WebRTC stream, or synthetic generator, feed `RgbaFrame` objects directly into `ReceiptStitcher`:

```ts
import { ReceiptStitcher, type RgbaFrame } from "long-receipt-scanner";

const stitcher = new ReceiptStitcher({
  format: "png",
  outputWidth: 800,
  enhance: true,
});

// Feed frames one by one as they arrive
function onCanvasFrame(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const frame: RgbaFrame = {
    data: imageData.data,
    width,
    height,
    timestampMs: Date.now(),
  };

  const progress = stitcher.addFrame(frame);
  if (progress.status === "too_fast") {
    // Show custom "Slow down!" warning in your UI
  }
}

// When done, encode to PNG/JPEG Blob + Data URL
const result = await stitcher.finalize();
```

Or stitch a pre-collected array of frames in one call:

```ts
import { stitchFrames } from "long-receipt-scanner";

const result = await stitchFrames(frames, {
  format: "jpeg",
  quality: 0.9,
  outputWidth: 800,
});
```

---

### Recipe 5: Drop-in `<ReceiptScanner />` (Zero Custom UI Needed)

For rapid prototyping, use the built-in self-contained component (requires no Tailwind or external CSS):

```tsx
"use client";

import { ReceiptScanner } from "long-receipt-scanner/react";

export default function QuickScanPage() {
  return (
    <ReceiptScanner
      mode="both"           // "camera" | "video" | "both"
      format="png"          // "png" | "jpeg"
      quality={0.9}
      outputWidth={800}
      enhance={false}
      onComplete={(result) => {
        console.log(result.width, result.height, result.blob);
      }}
      onError={(err) => console.error(err)}
    />
  );
}
```

---

## API Reference

### `useReceiptScanner(options?: LiveCameraOptions)`

Returns:

| Property | Type | Description |
| :--- | :--- | :--- |
| `state` | `ReceiptScannerState` | `{ status, error, progress, result, isCameraActive }` |
| `videoRef` | `RefObject<HTMLVideoElement \| null>` | Attach to your `<video muted playsInline autoPlay />` |
| `startCamera()` | `() => Promise<void>` | Requests rear camera access and attaches stream to `videoRef` |
| `stopCamera()` | `() => void` | Stops all camera `MediaStreamTrack`s cleanly |
| `startScan()` | `() => Promise<void>` | Starts live frame stitching (calls `startCamera()` if camera is off, and applies latest options) |
| `finishScan()` | `() => Promise<StitchResult \| null>` | Stops frame capture and encodes the final PNG/JPEG |
| `scanVideoFile(source, opts?)` | `(File \| Blob \| string, Partial<VideoStitchOptions>?) => Promise<StitchResult \| null>` | Stitches a recorded video file using the same hook state |
| `reset()` | `() => void` | Aborts in-flight video stitching and clears current stitched buffer/result |

### `ScanStatus` Lifecycle

```text
idle → initializing → ready → panning ⇄ too_fast → processing → done
                                                              ↘ error
```

- `ready`: Camera is open or first frame captured; waiting for downward movement.
- `panning`: Actively stitching new strips as the user pans downward.
- `too_fast`: Movement exceeded `maxShiftRatio` or overlap confidence dropped below `minConfidence` — prompt the user to slow down.
- `processing`: Encoding the stitched RGBA strips into PNG/JPEG.
- `done`: `state.result` is ready (`blob`, `dataUrl`, `width`, `height`, `format`, `frameCount`, `durationMs`).

### Options Reference

| Option | Default | Applies To | Description |
| :--- | :--- | :--- | :--- |
| `format` | `"png"` | All | Output image format: `"png"` or `"jpeg"`. |
| `quality` | `0.9` | All | JPEG quality in `(0, 1]`. Ignored for PNG. |
| `outputWidth` | `800` | All | Output width in pixels. `800–1000` is ideal for receipt OCR and mobile RAM. |
| `enhance` | `false` | All | Applies grayscale + percentile contrast stretch + mild sharpening. |
| `minShiftPx` | `12` | All | Minimum downward pan shift (px) before accepting a new strip (skips paused/duplicate frames). |
| `maxShiftRatio` | `0.65` | All | Maximum downward shift as a fraction of frame height before flagging `too_fast`. |
| `minConfidence` | `0.35` | All | Minimum NCC correlation score in `[0, 1]` required to accept a frame. |
| `blendHeight` | `16` | All | Vertical linear alpha-feathering height (px) to smooth seams. |
| `onProgress` | `undefined` | All | Callback receiving `StitchProgress` on each evaluated frame. |
| `fps` | `4` | Video | Target frame sampling rate for `stitchReceiptVideo`. |
| `maxFrames` | `300` | Video | Upper cap on frames extracted from a video file. |
| `signal` | `undefined` | Video | `AbortSignal` to cancel video processing. |
| `facingMode` | `"environment"` | Camera | Camera facing mode (`"environment"` or `"user"`). |
| `captureIntervalMs` | `200` | Camera | Interval (ms) between live camera frame captures. |
| `maxHeight` | `24000` | Camera | Safety height cap (px) for live camera scans. |

### `StitchResult`

```ts
interface StitchResult {
  blob: Blob;          // Encoded PNG or JPEG Blob (ready for FormData / download)
  dataUrl: string;     // "data:image/png;base64,..." or "data:image/jpeg;base64,..."
  width: number;       // Final image width in px
  height: number;      // Final image height in px
  format: "png" | "jpeg";
  frameCount: number;  // Number of accepted frames stitched
  durationMs: number;  // Total processing time in ms
}
```

---

## Mobile Scanning Tips

- **HTTPS required for Live Camera:** Mobile browsers (iOS Safari & Android Chrome) block `getUserMedia` over plain HTTP on LAN IPs. Use HTTPS in production and a tunnel (e.g. `cloudflared tunnel --url http://localhost:3000`) or trusted HTTPS cert during development.
- **Framing:** Hold the phone parallel to the receipt so the paper fills ~70–80% of the frame width.
- **Panning speed:** Move **slowly and steadily downward** in one smooth pass. Show a clear visual indicator when `state.status === "too_fast"`.
- **Ultra-long receipts on older phones:** Prefer `format: "jpeg"`, `quality: 0.85`, and `outputWidth: 800` for smaller file sizes and faster encoding.

---

## License

MIT
