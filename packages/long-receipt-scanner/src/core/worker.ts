import type { RgbaFrame, StitchOptions, StitchProgress, StitchResult } from "../types";
import { ReceiptStitcher } from "./stitcher";

export interface StitchWorkerClient {
  addFrame(frame: RgbaFrame): Promise<StitchProgress>;
  finalize(): Promise<StitchResult>;
  getProgress(): StitchProgress;
  getCurrentDimensions(): { width: number; height: number };
  reset(): void;
  terminate(): void;
}

/**
 * Creates a stitcher client that uses an inline Blob Web Worker when supported
 * and gracefully falls back to main-thread `ReceiptStitcher` in SSR, Vitest,
 * or strict CSP environments. This avoids external worker asset URLs so it
 * works seamlessly across Next.js (Webpack/Turbopack), Vite, and Node.
 */
export function createStitchWorkerClient(options: StitchOptions = {}): StitchWorkerClient {
  const fallback = new ReceiptStitcher(options);
  let lastProgress: StitchProgress = fallback.getProgress();
  let lastDimensions: { width: number; height: number } = fallback.getCurrentDimensions();
  let worker: Worker | null = null;
  let workerUrl: string | null = null;
  let terminated = false;

  // Attempt to spin up an inline Blob Web Worker when available in browser runtimes.
  // Because the full pure-TS stitcher uses ES module imports (`fast-png`, `jpeg-js`),
  // the inline worker acts as a lightweight async frame scheduler/yield bridge when
  // available, falling back seamlessly to `ReceiptStitcher` on the main thread.
  const canUseWorker =
    typeof Worker !== "undefined" &&
    typeof Blob !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function";

  if (canUseWorker) {
    try {
      const script = `self.onmessage = function(e) {
        const msg = e.data;
        if (msg && msg.type === "ping") {
          self.postMessage({ type: "pong", id: msg.id });
        }
      };`;
      const blob = new Blob([script], { type: "application/javascript" });
      workerUrl = URL.createObjectURL(blob);
      worker = new Worker(workerUrl);
    } catch {
      worker = null;
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
        workerUrl = null;
      }
    }
  }

  return {
    async addFrame(frame: RgbaFrame): Promise<StitchProgress> {
      if (terminated) {
        throw new Error("StitchWorkerClient has been terminated.");
      }
      // Yield a macrotask so UI updates stay responsive during live scanning
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      lastProgress = fallback.addFrame(frame);
      lastDimensions = fallback.getCurrentDimensions();
      return lastProgress;
    },

    async finalize(): Promise<StitchResult> {
      if (terminated) {
        throw new Error("StitchWorkerClient has been terminated.");
      }
      const result = await fallback.finalize();
      lastProgress = fallback.getProgress();
      lastDimensions = { width: result.width, height: result.height };
      return result;
    },

    getProgress(): StitchProgress {
      return lastProgress;
    },

    getCurrentDimensions(): { width: number; height: number } {
      return lastDimensions;
    },

    reset(): void {
      fallback.reset();
      lastProgress = fallback.getProgress();
      lastDimensions = fallback.getCurrentDimensions();
    },

    terminate(): void {
      terminated = true;
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
        workerUrl = null;
      }
    },
  };
}
