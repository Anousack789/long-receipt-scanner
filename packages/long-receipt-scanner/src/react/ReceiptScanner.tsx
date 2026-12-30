"use client";

import React, { useEffect, useRef, useState } from "react";
import type { OutputFormat, ScanStatus, StitchResult } from "../types";
import { useReceiptScanner } from "./useReceiptScanner";

export interface ReceiptScannerProps {
  format?: OutputFormat;
  quality?: number;
  outputWidth?: number;
  enhance?: boolean;
  mode?: "camera" | "video" | "both";
  onComplete?: (result: StitchResult) => void;
  onError?: (error: Error) => void;
  className?: string;
}

const STATUS_META: Record<
  ScanStatus,
  { label: string; bg: string; color: string }
> = {
  idle: { label: "Idle", bg: "#e2e8f0", color: "#334155" },
  initializing: { label: "Initializing", bg: "#dbeafe", color: "#1e40af" },
  ready: { label: "Ready", bg: "#dcfce7", color: "#166534" },
  panning: { label: "Panning", bg: "#dbeafe", color: "#1d4ed8" },
  too_fast: {
    label: "Too fast - slow down",
    bg: "#fee2e2",
    color: "#b91c1c",
  },
  processing: { label: "Processing", bg: "#fef3c7", color: "#92400e" },
  done: { label: "Done", bg: "#dcfce7", color: "#166534" },
  error: { label: "Error", bg: "#fee2e2", color: "#b91c1c" },
};

const styles: Record<string, React.CSSProperties> = {
  root: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    maxWidth: 520,
    width: "100%",
    margin: "0 auto",
    border: "1px solid #e2e8f0",
    borderRadius: 16,
    backgroundColor: "#ffffff",
    color: "#0f172a",
    boxShadow: "0 4px 20px rgba(15, 23, 42, 0.06)",
    overflow: "hidden",
    boxSizing: "border-box",
  },
  tabs: {
    display: "flex",
    borderBottom: "1px solid #e2e8f0",
    backgroundColor: "#f8fafc",
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    padding: "10px 12px",
    border: "none",
    borderRadius: 10,
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    backgroundColor: "transparent",
    color: "#475569",
    transition: "all 150ms ease",
  },
  tabActive: {
    backgroundColor: "#ffffff",
    color: "#0f172a",
    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.1)",
  },
  body: {
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  badge: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "4px 10px",
    borderRadius: 9999,
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.01em",
  },
  stats: {
    fontSize: 12,
    color: "#475569",
    fontVariantNumeric: "tabular-nums",
  },
  viewport: {
    position: "relative",
    width: "100%",
    aspectRatio: "3 / 4",
    maxHeight: 460,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#0f172a",
  },
  video: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "block",
  },
  guideOverlay: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  guideBox: {
    width: "74%",
    height: "84%",
    border: "2px dashed rgba(255, 255, 255, 0.85)",
    borderRadius: 12,
    boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.25)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 8px",
    boxSizing: "border-box",
  },
  guideLabel: {
    fontSize: 11,
    fontWeight: 600,
    color: "#ffffff",
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    padding: "3px 8px",
    borderRadius: 9999,
  },
  centerLine: {
    width: "100%",
    height: 1,
    backgroundColor: "rgba(56, 189, 248, 0.85)",
  },
  cameraPlaceholder: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    color: "#cbd5e1",
    fontSize: 14,
    padding: 16,
    textAlign: "center",
    gap: 8,
  },
  dropzone: {
    border: "2px dashed #cbd5e1",
    borderRadius: 12,
    padding: "28px 16px",
    textAlign: "center",
    backgroundColor: "#f8fafc",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 8,
    transition: "border-color 150ms ease, background-color 150ms ease",
  },
  dropzoneActive: {
    borderColor: "#2563eb",
    backgroundColor: "#eff6ff",
  },
  progressWrap: {
    width: "100%",
    height: 8,
    backgroundColor: "#e2e8f0",
    borderRadius: 9999,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    backgroundColor: "#2563eb",
    transition: "width 120ms ease",
  },
  controls: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
  },
  btnPrimary: {
    flex: 1,
    minWidth: 110,
    padding: "11px 14px",
    borderRadius: 10,
    border: "none",
    backgroundColor: "#2563eb",
    color: "#ffffff",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  btnSuccess: {
    flex: 1,
    minWidth: 110,
    padding: "11px 14px",
    borderRadius: 10,
    border: "none",
    backgroundColor: "#16a34a",
    color: "#ffffff",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  btnSecondary: {
    padding: "11px 14px",
    borderRadius: 10,
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    color: "#0f172a",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  btnDisabled: {
    opacity: 0.55,
    cursor: "not-allowed",
  },
  errorBox: {
    padding: "10px 12px",
    borderRadius: 10,
    backgroundColor: "#fef2f2",
    border: "1px solid #fecaca",
    color: "#991b1b",
    fontSize: 13,
  },
  hint: {
    fontSize: 12,
    color: "#64748b",
    margin: 0,
  },
  previewCard: {
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#f8fafc",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  previewScroll: {
    maxHeight: 360,
    overflowY: "auto",
    borderRadius: 8,
    backgroundColor: "#e2e8f0",
    padding: 8,
    textAlign: "center",
  },
  previewImg: {
    maxWidth: "100%",
    height: "auto",
    borderRadius: 4,
    backgroundColor: "#ffffff",
    boxShadow: "0 2px 8px rgba(15, 23, 42, 0.1)",
  },
  metaRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    fontSize: 12,
    color: "#334155",
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ReceiptScanner({
  format = "png",
  quality = 0.9,
  outputWidth = 800,
  enhance = false,
  mode = "both",
  onComplete,
  onError,
  className,
}: ReceiptScannerProps) {
  const [activeMode, setActiveMode] = useState<"camera" | "video">(
    mode === "video" ? "video" : "camera"
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isScanningLive, setIsScanningLive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastResultRef = useRef<StitchResult | null>(null);
  const lastErrorRef = useRef<string | null>(null);

  const {
    state,
    videoRef,
    startCamera,
    stopCamera,
    startScan,
    finishScan,
    scanVideoFile,
    reset,
  } = useReceiptScanner({
    format,
    quality,
    outputWidth,
    enhance,
  });

  useEffect(() => {
    if (mode !== "both") {
      setActiveMode(mode);
    }
  }, [mode]);

  useEffect(() => {
    if (state.result && state.result !== lastResultRef.current) {
      lastResultRef.current = state.result;
      setIsScanningLive(false);
      onComplete?.(state.result);
    }
  }, [state.result, onComplete]);

  useEffect(() => {
    if (state.error && state.error !== lastErrorRef.current) {
      lastErrorRef.current = state.error;
      setIsScanningLive(false);
      onError?.(new Error(state.error));
    }
    if (!state.error) {
      lastErrorRef.current = null;
    }
  }, [state.error, onError]);

  const handleModeSwitch = (nextMode: "camera" | "video") => {
    if (nextMode === activeMode) return;
    if (activeMode === "camera" && state.isCameraActive) {
      stopCamera();
      setIsScanningLive(false);
    }
    setActiveMode(nextMode);
  };

  const handleStartScan = async () => {
    try {
      await startScan();
      setIsScanningLive(true);
    } catch {
      setIsScanningLive(false);
    }
  };

  const handleFinishScan = async () => {
    setIsScanningLive(false);
    try {
      await finishScan();
    } catch {
      // Error is handled via state.error + onError effect.
    }
  };

  const handleReset = () => {
    setIsScanningLive(false);
    lastResultRef.current = null;
    reset();
  };

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      await scanVideoFile(file);
    } catch {
      // Error is handled via state.error + onError effect.
    }
  };

  const handleDownload = () => {
    if (!state.result) return;
    const ext = state.result.format === "jpeg" ? "jpg" : "png";
    const link = document.createElement("a");
    link.href = state.result.dataUrl;
    link.download = `receipt-${state.result.width}x${state.result.height}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const statusMeta = STATUS_META[state.status] ?? STATUS_META.idle;
  const isProcessingVideo =
    activeMode === "video" &&
    (state.status === "initializing" ||
      state.status === "panning" ||
      state.status === "too_fast" ||
      state.status === "processing");
  const progressPct = Math.round((state.progress.progress ?? 0) * 100);

  return (
    <div style={styles.root} className={className}>
      {mode === "both" && (
        <div style={styles.tabs} role="tablist" aria-label="Scan mode">
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === "camera"}
            onClick={() => handleModeSwitch("camera")}
            style={{
              ...styles.tab,
              ...(activeMode === "camera" ? styles.tabActive : null),
            }}
          >
            Live Camera
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === "video"}
            onClick={() => handleModeSwitch("video")}
            style={{
              ...styles.tab,
              ...(activeMode === "video" ? styles.tabActive : null),
            }}
          >
            Video File
          </button>
        </div>
      )}

      <div style={styles.body}>
        <div style={styles.headerRow}>
          <span
            style={{
              ...styles.badge,
              backgroundColor: statusMeta.bg,
              color: statusMeta.color,
            }}
          >
            {statusMeta.label}
          </span>
          <span style={styles.stats}>
            {state.progress.currentHeight}px &middot;{" "}
            {state.progress.framesAccepted} frames
          </span>
        </div>

        {activeMode === "camera" ? (
          <>
            <div style={styles.viewport}>
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                style={styles.video}
              />
              {!state.isCameraActive && (
                <div style={styles.cameraPlaceholder}>
                  <span>Camera is off</span>
                  <span style={{ fontSize: 12, color: "#94a3b8" }}>
                    Tap &ldquo;Open Camera&rdquo; or &ldquo;Start Scan&rdquo; to
                    begin
                  </span>
                </div>
              )}
              {state.isCameraActive && (
                <div style={styles.guideOverlay}>
                  <div style={styles.guideBox}>
                    <span style={styles.guideLabel}>
                      Align receipt inside frame
                    </span>
                    <div style={styles.centerLine} />
                    <span style={styles.guideLabel}>
                      Pan slowly downward &darr;
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div style={styles.controls}>
              {!state.isCameraActive ? (
                <button
                  type="button"
                  onClick={() => startCamera().catch(() => {})}
                  disabled={state.status === "initializing"}
                  style={{
                    ...styles.btnSecondary,
                    ...(state.status === "initializing"
                      ? styles.btnDisabled
                      : null),
                  }}
                >
                  Open Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsScanningLive(false);
                    stopCamera();
                  }}
                  style={styles.btnSecondary}
                >
                  Stop Camera
                </button>
              )}

              {!isScanningLive ? (
                <button
                  type="button"
                  onClick={handleStartScan}
                  disabled={
                    state.status === "initializing" ||
                    state.status === "processing"
                  }
                  style={{
                    ...styles.btnPrimary,
                    ...(state.status === "initializing" ||
                    state.status === "processing"
                      ? styles.btnDisabled
                      : null),
                  }}
                >
                  Start Scan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishScan}
                  style={styles.btnSuccess}
                >
                  Finish Scan
                </button>
              )}

              <button
                type="button"
                onClick={handleReset}
                disabled={state.status === "processing"}
                style={{
                  ...styles.btnSecondary,
                  ...(state.status === "processing"
                    ? styles.btnDisabled
                    : null),
                }}
              >
                Reset
              </button>
            </div>
          </>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                handleFileSelected(file);
              }}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                handleFileSelected(file);
              }}
              style={{
                ...styles.dropzone,
                ...(isDragging ? styles.dropzoneActive : null),
              }}
            >
              <strong style={{ fontSize: 14 }}>
                Upload a panning receipt video
              </strong>
              <span style={{ fontSize: 12, color: "#64748b" }}>
                Drop .mp4, .mov, or .webm here, or tap to choose a file
              </span>
            </div>

            {isProcessingVideo && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={styles.progressWrap}>
                  <div
                    style={{
                      ...styles.progressBar,
                      width: `${Math.max(4, Math.min(100, progressPct))}%`,
                    }}
                  />
                </div>
                <span style={styles.hint}>
                  {progressPct}% &middot;{" "}
                  {state.progress.message ?? "Stitching frames..."}
                </span>
              </div>
            )}

            <div style={styles.controls}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessingVideo}
                style={{
                  ...styles.btnPrimary,
                  ...(isProcessingVideo ? styles.btnDisabled : null),
                }}
              >
                Choose Video
              </button>
              <button
                type="button"
                onClick={handleReset}
                style={styles.btnSecondary}
              >
                Reset
              </button>
            </div>
          </>
        )}

        {state.progress.message && !isProcessingVideo && !state.error && (
          <p style={styles.hint}>{state.progress.message}</p>
        )}

        {state.error && (
          <div style={styles.errorBox} role="alert">
            {state.error}
          </div>
        )}

        {state.result && (
          <div style={styles.previewCard}>
            <div style={styles.metaRow}>
              <strong>
                {state.result.width} &times; {state.result.height} px
              </strong>
              <span>
                {state.result.format.toUpperCase()} &middot;{" "}
                {formatFileSize(state.result.blob.size)} &middot;{" "}
                {state.result.frameCount} frames &middot;{" "}
                {Math.round(state.result.durationMs)} ms
              </span>
            </div>
            <div style={styles.previewScroll}>
              <img
                src={state.result.dataUrl}
                alt="Stitched receipt preview"
                style={styles.previewImg}
              />
            </div>
            <button
              type="button"
              onClick={handleDownload}
              style={styles.btnSuccess}
            >
              Download {state.result.format.toUpperCase()}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
