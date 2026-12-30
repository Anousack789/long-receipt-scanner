/**
 * Shared Contract for `long-receipt-scanner`.
 * Owned by Main (Coordinator) — workers must import and adhere strictly to these types.
 */

export type OutputFormat = "png" | "jpeg";

export type ScanStatus =
  | "idle"
  | "initializing"
  | "ready"
  | "panning"
  | "too_fast"
  | "processing"
  | "done"
  | "error";

export interface RgbaFrame {
  /** Raw RGBA pixel buffer (length === width * height * 4) */
  data: Uint8ClampedArray;
  width: number;
  height: number;
  /** Optional frame timestamp in milliseconds */
  timestampMs?: number;
}

export interface MatchResult {
  /** Horizontal shift in pixels relative to the previous frame */
  dx: number;
  /** Vertical downward pan shift in pixels relative to the previous frame */
  dy: number;
  /** Normalized Cross-Correlation confidence score in [-1, 1] */
  confidence: number;
}

export interface StitchProgress {
  /** Current status of the scanning/stitching pipeline */
  status: ScanStatus;
  /** Number of frames evaluated so far */
  framesProcessed: number;
  /** Number of frames accepted into the stitched receipt */
  framesAccepted: number;
  /** Current stitched receipt height in pixels */
  currentHeight: number;
  /** Progress ratio in [0, 1] when total duration/frames is known (video mode) */
  progress?: number;
  /** Human-readable status hint */
  message?: string;
}

export interface StitchOptions {
  /** Output image format (default: "png") */
  format?: OutputFormat;
  /** JPEG quality in (0, 1] (default: 0.9) */
  quality?: number;
  /** Target output width in pixels (default: 800). Keeps memory safe on mobile Safari. */
  outputWidth?: number;
  /** Apply receipt enhancement: grayscale + contrast normalization (default: false) */
  enhance?: boolean;
  /** Minimum downward shift in pixels before accepting a new strip (default: 12) */
  minShiftPx?: number;
  /** Maximum allowed downward shift as a fraction of frame height (default: 0.65) */
  maxShiftRatio?: number;
  /** Minimum NCC confidence threshold in [0, 1] to accept a match (default: 0.35) */
  minConfidence?: number;
  /** Seam blending height in pixels (default: 16) */
  blendHeight?: number;
  /** Optional progress callback */
  onProgress?: (progress: StitchProgress) => void;
}

export interface StitchResult {
  /** Encoded PNG or JPEG Blob */
  blob: Blob;
  /** Object URL or Data URL for immediate <img> preview */
  dataUrl: string;
  /** Final image width in pixels */
  width: number;
  /** Final image height in pixels */
  height: number;
  /** Output format used */
  format: OutputFormat;
  /** Number of frames stitched into the final image */
  frameCount: number;
  /** Total processing time in milliseconds */
  durationMs: number;
}

export interface VideoStitchOptions extends StitchOptions {
  /** Target frame extraction rate in FPS (default: 4) */
  fps?: number;
  /** Maximum number of frames to extract from the video (default: 300) */
  maxFrames?: number;
  /** AbortSignal to cancel processing */
  signal?: AbortSignal;
}

export interface LiveCameraOptions extends StitchOptions {
  /** Camera facing mode (default: "environment") */
  facingMode?: "environment" | "user";
  /** Capture interval in milliseconds (default: 200) */
  captureIntervalMs?: number;
  /** Maximum stitched height in pixels to prevent runaway memory (default: 24000) */
  maxHeight?: number;
}

export interface ReceiptScannerState {
  status: ScanStatus;
  error: string | null;
  progress: StitchProgress;
  result: StitchResult | null;
  isCameraActive: boolean;
}
