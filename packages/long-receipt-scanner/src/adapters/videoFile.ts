import { ReceiptStitcher } from "../core/stitcher";
import type {
  RgbaFrame,
  StitchProgress,
  StitchResult,
  VideoStitchOptions,
} from "../types";

const DEFAULT_FPS = 4;
const DEFAULT_MAX_FRAMES = 300;
const DEFAULT_OUTPUT_WIDTH = 800;
const SEEK_TIMEOUT_MS = 10_000;

function createAbortError(message = "Video stitching was aborted."): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException(message, "AbortError");
  }
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

function waitForEvent(
  target: HTMLVideoElement,
  eventName: string,
  signal?: AbortSignal,
  timeoutMs = SEEK_TIMEOUT_MS
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    let settled = false;

    const cleanup = () => {
      target.removeEventListener(eventName, onEvent);
      target.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };

    const onEvent = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const mediaErr = target.error;
      reject(
        new Error(
          mediaErr?.message
            ? `Failed to load video: ${mediaErr.message}`
            : "Failed to load or decode video."
        )
      );
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(createAbortError());
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Timed out waiting for video "${eventName}" event.`));
    }, timeoutMs);

    target.addEventListener(eventName, onEvent, { once: true });
    target.addEventListener("error", onError, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function seekVideo(
  video: HTMLVideoElement,
  timeSec: number,
  signal?: AbortSignal
): Promise<void> {
  throwIfAborted(signal);

  const clampedTime = Math.max(0, Math.min(timeSec, Math.max(0, video.duration - 0.001)));

  // If already at this timestamp and decoded, no seek event will fire in some browsers.
  if (Math.abs(video.currentTime - clampedTime) < 0.002 && video.readyState >= 2) {
    return;
  }

  const seekedPromise = waitForEvent(video, "seeked", signal);
  video.currentTime = clampedTime;
  await seekedPromise;

  // On some iOS Safari versions, ensure frame data is decoded after seek.
  if (video.readyState < 2) {
    await waitForEvent(video, "loadeddata", signal);
  }
}

/**
 * Extracts frames from a video File, Blob, or URL and stitches them into a single long receipt image.
 * Uses reliable `seeked` stepping compatible with Chrome, Firefox, and iOS Safari.
 */
export async function stitchReceiptVideo(
  videoSource: File | Blob | string,
  options: VideoStitchOptions = {}
): Promise<StitchResult> {
  if (typeof document === "undefined" || typeof window === "undefined") {
    throw new Error(
      "stitchReceiptVideo requires a browser environment with DOM support."
    );
  }

  const {
    fps = DEFAULT_FPS,
    maxFrames = DEFAULT_MAX_FRAMES,
    outputWidth = DEFAULT_OUTPUT_WIDTH,
    signal,
    onProgress,
    ...stitchOptions
  } = options;

  throwIfAborted(signal);

  const emitProgress = (progress: StitchProgress) => {
    onProgress?.(progress);
  };

  emitProgress({
    status: "initializing",
    framesProcessed: 0,
    framesAccepted: 0,
    currentHeight: 0,
    progress: 0,
    message: "Loading video...",
  });

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.preload = "auto";
  video.style.position = "fixed";
  video.style.width = "1px";
  video.style.height = "1px";
  video.style.opacity = "0";
  video.style.pointerEvents = "none";
  video.style.left = "-9999px";
  video.style.top = "0";

  let objectUrl: string | null = null;
  let canvas: HTMLCanvasElement | null = null;

  try {
    if (typeof videoSource === "string") {
      video.crossOrigin = "anonymous";
      video.src = videoSource;
    } else {
      objectUrl = URL.createObjectURL(videoSource);
      video.src = objectUrl;
    }

    // Attaching briefly improves reliable seeking on iOS Safari.
    document.body?.appendChild(video);

    const metadataPromise = waitForEvent(video, "loadedmetadata", signal);
    video.load();
    await metadataPromise;

    throwIfAborted(signal);

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("Video has an invalid or unknown duration.");
    }

    const srcWidth = video.videoWidth;
    const srcHeight = video.videoHeight;
    if (srcWidth <= 0 || srcHeight <= 0) {
      throw new Error("Video dimensions could not be determined.");
    }

    const safeFps = Math.max(0.1, fps);
    const safeMaxFrames = Math.max(1, Math.floor(maxFrames));
    const totalFrames = Math.min(
      safeMaxFrames,
      Math.max(1, Math.floor(duration * safeFps) + 1)
    );
    const stepSec = totalFrames > 1 ? duration / (totalFrames - 1) : 0;

    const targetWidth = Math.max(1, Math.round(outputWidth));
    const targetHeight = Math.max(
      1,
      Math.round((srcHeight / srcWidth) * targetWidth)
    );

    canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("Could not create 2D canvas context for video frame extraction.");
    }

    const stitcher = new ReceiptStitcher({
      ...stitchOptions,
      outputWidth: targetWidth,
      // Emit progress ourselves so `progress` in [0, 1] is always accurate and never duplicated.
      onProgress: undefined,
    });

    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(signal);

      const timeSec = Math.min(duration, i * stepSec);
      await seekVideo(video, timeSec, signal);

      throwIfAborted(signal);

      ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
      const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);

      const frame: RgbaFrame = {
        data: imageData.data,
        width: targetWidth,
        height: targetHeight,
        timestampMs: Math.round(timeSec * 1000),
      };

      const stitchProgress = stitcher.addFrame(frame);
      const ratio = (i + 1) / totalFrames;

      emitProgress({
        ...stitchProgress,
        progress: Math.min(0.95, ratio * 0.95),
        message:
          stitchProgress.message ??
          `Processing frame ${i + 1} of ${totalFrames}...`,
      });
    }

    throwIfAborted(signal);

    const beforeFinalize = stitcher.getProgress();
    emitProgress({
      ...beforeFinalize,
      status: "processing",
      progress: 0.96,
      message: "Encoding final receipt image...",
    });

    const result = await stitcher.finalize();

    emitProgress({
      status: "done",
      framesProcessed: totalFrames,
      framesAccepted: result.frameCount,
      currentHeight: result.height,
      progress: 1,
      message: "Done!",
    });

    return result;
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
      canvas = null;
    }
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
  }
}
