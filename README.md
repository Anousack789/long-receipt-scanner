# Long Receipt Scanner Monorepo

[![npm version](https://img.shields.io/npm/v/long-receipt-scanner.svg)](https://www.npmjs.com/package/long-receipt-scanner)
[![npm downloads](https://img.shields.io/npm/dm/long-receipt-scanner.svg)](https://www.npmjs.com/package/long-receipt-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/Anousack789/long-receipt-scanner)

Monorepo containing the reusable **`long-receipt-scanner`** package (client-side long receipt stitching for React / Next.js / browsers) and a **Next.js App Router** demo application for testing all scanning modes.

## Workspace Structure

```text
long-receipt-scanner/
├── packages/
│   └── long-receipt-scanner/   # Reusable npm package (core + headless React SDK)
│       └── README.md           # Full API docs & custom UI recipes
├── apps/
│   └── demo/                   # Next.js App Router test app (Live Camera, Video Upload, Synthetic Test)
└── scripts/
    └── dev-mobile.mjs          # Helper script for local HTTPS mobile testing
```

## Quick Start

```bash
pnpm install
pnpm --filter long-receipt-scanner build
pnpm dev
```

Open `http://localhost:3000` to test:
- **Synthetic Test**: Instant desktop test generating a 40–80 item receipt with simulated hand jitter.
- **Upload Video**: Upload any `.mp4`, `.mov`, or `.webm` panning video of a receipt.
- **Live Camera**: Test live panning directly from a phone camera.

## Testing on Mobile (HTTPS Required for Camera)

Option 1 — **Cloudflare Quick Tunnel** (recommended for iOS & Android, zero certificate warnings):
```bash
# Terminal 1
pnpm dev

# Terminal 2 (match the port printed by Next.js)
npx cloudflared tunnel --url http://localhost:3000
```

Option 2 — **Local LAN HTTPS** (prints your machine's LAN IP automatically):
```bash
pnpm dev:mobile
```

## Useful Scripts

```bash
pnpm test       # Run Vitest unit tests (core matcher, stitcher, pure-JS PNG/JPEG encoders)
pnpm typecheck  # Type-check both package and Next.js demo
pnpm build      # Build package (ESM/CJS/DTS) and Next.js demo app
```

For full integration docs, headless custom UI recipes, and API reference, see [packages/long-receipt-scanner/README.md](./packages/long-receipt-scanner/README.md).
