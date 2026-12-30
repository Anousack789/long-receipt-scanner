import { ReceiptStitcher } from "../core/stitcher";
import type {
  LiveCameraOptions,
  RgbaFrame,
  StitchProgress,
  StitchResult,
} from "../types";

const DEFAULT_FACING_MODE = "environment" as const;
const DEFAULT_CAPTURE_INTERVAL_MS = 200;
const DEFAULT_MAX_HEIGHT = 24_000;
const DEFAULT_OUTPUT_WIDTH = 800;

/**
 * Manages live camera streaming and periodic frame capture into a ReceiptStitcher.
 */
export class LiveCameraScanner {
  private options: LiveCameraOptions;
  private stitcher: ReceiptStitcher;
  private stream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private isScanning = false;

  constructor(options: LiveCameraOptions = {}) {
    this.options = options;
    this.stitcher = this.createStitcher();
  }

  /**
   * Updates scanner options (e.g. format, quality, outputWidth, enhance) without
   * restarting the active camera stream. Takes effect on the next `startScanning()`.
   */
  updateOptions(options: Partial<LiveCameraOptions>): void {
    this.options = {
      ...this.options,
      ...options,
    };
  }

  private createStitcher(): ReceiptStitcher {
    const {
      facingMode: _facingMode,
      captureIntervalMs: _captureIntervalMs,
      maxHeight: _maxHeight,
      onProgress: _onProgress,
      ...stitchOptions
    } = this.options;

    return new ReceiptStitcher({
      ...stitchOptions,
      outputWidth: stitchOptions.outputWidth ?? DEFAULT_OUTPUT_WIDTH,
      onProgress: undefined,
    });
  }

  private emitProgress(progress: StitchProgress): void {
    this.options.onProgress?.(progress);
  }

  /**
   * Starts the camera stream and attaches it to the given `<video>` element.
   */
  async start(videoElement: HTMLVideoElement): Promise<void> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      throw new Error(
        "Camera API (navigator.mediaDevices.getUserMedia) is not available in this environment."
      );
    }

    this.stopCamera();

    const facingMode = this.options.facingMode ?? DEFAULT_FACING_MODE;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });

    this.stream = stream;
    this.videoElement = videoElement;

    videoElement.muted = true;
    videoElement.playsInline = true;
    videoElement.setAttribute("muted", "");
    videoElement.setAttribute("playsinline", "");
    videoElement.srcObject = stream;

    await videoElement.play();

    this.emitProgress({
      ...this.stitcher.getProgress(),
      status: "ready",
      message: "Camera ready. Press Start Scanning and pan slowly downward.",
    });
  }

  /**
   * Begins capturing frames at `captureIntervalMs` and stitching them live.
   */
  startScanning(): void {
    if (!this.videoElement || !this.stream) {
      throw new Error("Camera is not started. Call start(videoElement) first.");
    }

    this.stopCaptureLoop();
    this.stitcher = this.createStitcher();
    this.isScanning = true;

    const captureIntervalMs = Math.max(
      50,
      this.options.captureIntervalMs ?? DEFAULT_CAPTURE_INTERVAL_MS
    );
    const maxHeight = Math.max(100, this.options.maxHeight ?? DEFAULT_MAX_HEIGHT);

    // Capture an initial frame immediately for snappy feedback.
    this.captureFrame(maxHeight);

    this.intervalId = setInterval(() => {
      this.captureFrame(maxHeight);
    }, captureIntervalMs);
  }

  private captureFrame(maxHeight: number): void {
    if (!this.isScanning || !this.videoElement) return;

    const video = this.videoElement;
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return;
    }

    const currentDims = this.stitcher.getCurrentDimensions();
    if (currentDims.height >= maxHeight) {
      this.stopCaptureLoop();
      this.emitProgress({
        ...this.stitcher.getProgress(),
        message: `Maximum height (${maxHeight}px) reached. Finish scan to export.`,
      });
      return;
    }

    const targetWidth = Math.max(
      1,
      Math.round(this.options.outputWidth ?? DEFAULT_OUTPUT_WIDTH)
    );
    const targetHeight = Math.max(
      1,
      Math.round((video.videoHeight / video.videoWidth) * targetWidth)
    );

    if (!this.canvas) {
      this.canvas = document.createElement("canvas");
    }
    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    }
    if (!this.ctx) return;

    this.ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    const imageData = this.ctx.getImageData(0, 0, targetWidth, targetHeight);

    const frame: RgbaFrame = {
      data: imageData.data,
      width: targetWidth,
      height: targetHeight,
      timestampMs: Date.now(),
    };

    const progress = this.stitcher.addFrame(frame);

    if (progress.currentHeight >= maxHeight) {
      this.stopCaptureLoop();
      this.emitProgress({
        ...progress,
        message: `Maximum height (${maxHeight}px) reached. Finish scan to export.`,
      });
      return;
    }

    this.emitProgress(progress);
  }

  private stopCaptureLoop(): void {
    this.isScanning = false;
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Stops capturing frames, encodes the stitched receipt, and returns the result.
   */
  async stopAndFinalize(): Promise<StitchResult> {
    this.stopCaptureLoop();

    const currentProgress = this.stitcher.getProgress();
    this.emitProgress({
      ...currentProgress,
      status: "processing",
      message: "Encoding final receipt image...",
    });

    const result = await this.stitcher.finalize();

    this.emitProgress({
      status: "done",
      framesProcessed: currentProgress.framesProcessed,
      framesAccepted: result.frameCount,
      currentHeight: result.height,
      progress: 1,
      message: "Done!",
    });

    return result;
  }

  /**
   * Stops frame capturing and releases all MediaStream camera tracks.
   */
  stopCamera(): void {
    this.stopCaptureLoop();

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    if (this.videoElement) {
      this.videoElement.srcObject = null;
      this.videoElement = null;
    }
  }

  /**
   * Stops any active capture loop and resets internal stitching state.
   */
  reset(): void {
    this.stopCaptureLoop();
    this.stitcher.reset();

    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
      this.canvas = null;
      this.ctx = null;
    }

    this.emitProgress({
      status: this.stream ? "ready" : "idle",
      framesProcessed: 0,
      framesAccepted: 0,
      currentHeight: 0,
      message: this.stream ? "Ready to scan." : undefined,
    });
  }

  getProgress(): StitchProgress {
    return this.stitcher.getProgress();
  }

  getCurrentDimensions(): { width: number; height: number } {
    return this.stitcher.getCurrentDimensions();
  }

  isActive(): boolean {
    return this.stream !== null;
  }
}
