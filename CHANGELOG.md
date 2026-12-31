# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.2] - 2026-12-31

### Changed

- Linked GitHub `repository`, `homepage`, and `bugs` metadata in `package.json`.
- Added npm, bundle size, and GitHub badges to READMEs.

## [1.0.1] - 2026-12-31

### Changed

- Added npm `keywords`, `author`, and improved package description for npmjs search discoverability.

## [1.0.0] - 2026-12-31

First stable release of `long-receipt-scanner` and its Next.js App Router demo application.

### Added

- **Core Stitching Engine (`long-receipt-scanner`)**:
  - Pure TypeScript downscaled grayscale Normalized Cross-Correlation (NCC) vertical + horizontal shift matcher (`matchConsecutiveFrames`) anchored to the lower frame band to handle large downward pans (up to 65% of frame height) and hand jitter.
  - Strip-based `ReceiptStitcher` and `stitchFrames` with bilinear width normalization, horizontal jitter compensation, vertical linear alpha-feathering at seams, duplicate-frame skipping, and `too_fast` speed detection.
  - Optional receipt enhancement (`enhanceReceiptRgba`) with grayscale conversion, percentile contrast stretching, and mild sharpening.
  - Pure-JS PNG (`fast-png`) and JPEG (`jpeg-js`) raw RGBA encoders (`encodeRgbaImage`) that bypass mobile browser `<canvas>` maximum height limits (safe for ultra-long receipts on iOS Safari).
  - Inline Blob Web Worker client (`createStitchWorkerClient`) with automatic main-thread fallback for SSR, Vite, Webpack, Turbopack, and Vitest.
- **Browser Adapters & Headless React/Next.js SDK (`long-receipt-scanner/react`)**:
  - `stitchReceiptVideo` adapter for recorded `.mp4`/`.mov`/`.webm` panning videos with `seeked` frame stepping, progress reporting, and `AbortSignal` cancellation.
  - `LiveCameraScanner` adapter for rear mobile cameras (`getUserMedia`) with live height capping (`maxHeight`) and live option updates (`updateOptions`).
  - Headless `useReceiptScanner` hook (`"use client"`, SSR-safe) giving host apps 100% control over custom UI, overlays, i18n, and upload flows.
  - Self-contained drop-in `<ReceiptScanner />` component for rapid prototyping with zero CSS/Tailwind setup.
- **Next.js App Router Demo App (`apps/demo`)**:
  - Interactive test workspace with **Synthetic Long Receipt Test**, **Video Upload**, and **Live Camera** modes, shared settings panel, zoomable side-by-side result inspector, and `pnpm dev:mobile` HTTPS launcher.
- **Documentation & Tests**:
  - Comprehensive headless custom-UI recipes and API reference in `packages/long-receipt-scanner/README.md` and root `README.md`.
  - Vitest unit test suite covering NCC matching, large-step jittered stitching, duplicate skipping, enhancement, PNG/JPEG encoding, and >100 KB pure-JS Base64 parity.
