# long-receipt-scanner

Framework-agnostic TypeScript library and React/Next.js SDK for stitching long thermal receipts from a **live mobile camera** or a **recorded panning video** into a single crisp PNG or JPEG image — completely client-side.

Uses pure-JS encoders (`fast-png` / `jpeg-js`) instead of relying on `<canvas>.toBlob()` so ultra-long receipts do not hit iOS Safari canvas height limits.

## Features

- **Live Camera Scanner** (`LiveCameraScanner` & `useReceiptScanner`) with real-time panning guidance (`ready`, `panning`, `too_fast`, `processing`)
- **Video File Stitcher** (`stitchReceiptVideo`) using reliable `seeked` stepping across Chrome, Firefox, and iOS Safari
- **Drop-in React Component** (`<ReceiptScanner />`) with zero Tailwind requirement (self-contained inline styles)
- **Receipt Enhancement** (optional grayscale + contrast normalization)
- **Next.js App Router Ready** (`"use client"` entrypoint at `long-receipt-scanner/react`, SSR-safe helpers)

## Installation

```bash
pnpm add long-receipt-scanner
# or
npm install long-receipt-scanner
```

> `react >= 18` is an optional peer dependency (only required when importing `long-receipt-scanner/react`).

## Quick Start (Next.js App Router / React)

### 1. Drop-in `<ReceiptScanner />`

```tsx
"use client";

import { ReceiptScanner } from "long-receipt-scanner/react";

export default function ScanPage() {
  return (
    <ReceiptScanner
      mode="both"
      format="png"
      outputWidth={800}
      enhance={false}
      onComplete={(result) => {
        console.log("Stitched receipt:", result.width, "x", result.height);
        console.log("Blob size:", result.blob.size, "bytes");
      }}
      onError={(error) => {
        console.error("Scan failed:", error.message);
      }}
    />
  );
}
```

### 2. Headless `useReceiptScanner` Hook

```tsx
"use client";

import { useReceiptScanner } from "long-receipt-scanner/react";

export default function CustomScanner() {
  const {
    state,
    videoRef,
    startCamera,
    startScan,
    finishScan,
    scanVideoFile,
    reset,
  } = useReceiptScanner({
    format: "jpeg",
    quality: 0.9,
    outputWidth: 800,
    enhance: true,
    facingMode: "environment",
    captureIntervalMs: 200,
  });

  return (
    <div>
      <video ref={videoRef} muted playsInline autoPlay style={{ width: "100%" }} />
      <p>Status: {state.status} | Height: {state.progress.currentHeight}px</p>

      <button onClick={() => startCamera()}>Open Camera</button>
      <button onClick={() => startScan()}>Start Scan</button>
      <button onClick={() => finishScan()}>Finish</button>
      <button onClick={() => reset()}>Reset</button>

      <input
        type="file"
        accept="video/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) scanVideoFile(file);
        }}
      />

      {state.result && (
        <img src={state.result.dataUrl} alt="Stitched receipt" />
      )}
    </div>
  );
}
```

### 3. Stitch a Video File (Vanilla JS / TypeScript)

```ts
import { stitchReceiptVideo } from "long-receipt-scanner";

const controller = new AbortController();

const result = await stitchReceiptVideo(file, {
  fps: 4,
  maxFrames: 300,
  outputWidth: 800,
  format: "png",
  enhance: true,
  signal: controller.signal,
  onProgress: (p) => {
    console.log(`${Math.round((p.progress ?? 0) * 100)}% - ${p.currentHeight}px`);
  },
});

// Download or upload result.blob
const url = result.dataUrl;
```

## Options Reference

| Option | Default | Description |
| --- | --- | --- |
| `format` | `"png"` | Output format (`"png"` or `"jpeg"`). |
| `quality` | `0.9` | JPEG quality in `(0, 1]`. |
| `outputWidth` | `800` | Target width in pixels. Keeps memory safe on mobile Safari. |
| `enhance` | `false` | Apply grayscale + contrast normalization for crisp receipt text. |
| `minShiftPx` | `12` | Minimum downward pan shift before accepting a new strip. |
| `maxShiftRatio` | `0.65` | Maximum shift ratio before flagging `too_fast`. |
| `minConfidence` | `0.35` | Minimum NCC confidence threshold in `[0, 1]`. |
| `blendHeight` | `16` | Seam feathering height in pixels. |
| `fps` | `4` | Video mode frame extraction rate. |
| `maxFrames` | `300` | Video mode frame cap. |
| `facingMode` | `"environment"` | Live camera facing mode. |
| `captureIntervalMs` | `200` | Live camera frame capture interval in ms. |
| `maxHeight` | `24000` | Live camera safety cap for stitched height in px. |

## Mobile Scanning Tips

- Hold the phone **parallel** to the receipt and fill ~70–80% of the frame width with the receipt paper.
- Move **slowly and steadily downward** in a single continuous pass. If the badge turns red (`Too fast - slow down`), pause briefly or slow your pan speed.
- Use **even lighting** and avoid casting a strong shadow across the receipt.
- For **very long receipts** on older phones, use `format: "jpeg"`, `quality: 0.85`, and `outputWidth: 800` to keep memory usage and file size small.
- **iOS Safari**: camera access requires HTTPS (or `localhost` during development) and `playsInline muted` on the `<video>` element (handled automatically by `<ReceiptScanner />` and `LiveCameraScanner`).
