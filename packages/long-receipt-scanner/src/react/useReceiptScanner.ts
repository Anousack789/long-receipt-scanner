"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LiveCameraScanner } from "../adapters/liveCamera";
import { stitchReceiptVideo } from "../adapters/videoFile";
import type {
  LiveCameraOptions,
  ReceiptScannerState,
  StitchProgress,
  StitchResult,
  VideoStitchOptions,
} from "../types";

const INITIAL_PROGRESS: StitchProgress = {
  status: "idle",
  framesProcessed: 0,
  framesAccepted: 0,
  currentHeight: 0,
};

const INITIAL_STATE: ReceiptScannerState = {
  status: "idle",
  error: null,
  progress: INITIAL_PROGRESS,
  result: null,
  isCameraActive: false,
};

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/**
 * React hook for scanning long receipts using either the live camera or a video file.
 * SSR-safe and automatically cleans up camera tracks on unmount.
 */
export function useReceiptScanner(options: LiveCameraOptions = {}) {
  const [state, setState] = useState<ReceiptScannerState>(INITIAL_STATE);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerRef = useRef<LiveCameraScanner | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const optionsRef = useRef<LiveCameraOptions>(options);

  optionsRef.current = options;

  const handleProgress = useCallback((progress: StitchProgress) => {
    setState((prev) => ({
      ...prev,
      status: progress.status,
      progress,
      error: progress.status === "error" ? prev.error : null,
    }));
    optionsRef.current.onProgress?.(progress);
  }, []);

  const getScanner = useCallback((): LiveCameraScanner => {
    if (!scannerRef.current) {
      scannerRef.current = new LiveCameraScanner({
        ...optionsRef.current,
        onProgress: handleProgress,
      });
    }
    return scannerRef.current;
  }, [handleProgress]);

  const stopCamera = useCallback(() => {
    scannerRef.current?.stopCamera();
    setState((prev) => ({
      ...prev,
      isCameraActive: false,
      status:
        prev.status === "ready" ||
        prev.status === "panning" ||
        prev.status === "too_fast"
          ? "idle"
          : prev.status,
    }));
  }, []);

  const startCamera = useCallback(async () => {
    if (typeof window === "undefined") return;
    const videoEl = videoRef.current;
    if (!videoEl) {
      const message = "Video element ref is not mounted yet.";
      setState((prev) => ({ ...prev, status: "error", error: message }));
      throw new Error(message);
    }

    abortRef.current?.abort();
    abortRef.current = null;

    // Recreate scanner so latest options (format, quality, enhance, outputWidth) apply.
    scannerRef.current?.stopCamera();
    scannerRef.current = new LiveCameraScanner({
      ...optionsRef.current,
      onProgress: handleProgress,
    });

    setState((prev) => ({
      ...prev,
      status: "initializing",
      error: null,
      result: null,
      progress: {
        ...INITIAL_PROGRESS,
        status: "initializing",
        message: "Requesting camera access...",
      },
    }));

    try {
      await scannerRef.current.start(videoEl);
      setState((prev) => ({
        ...prev,
        status: "ready",
        isCameraActive: true,
        error: null,
        progress: {
          ...prev.progress,
          status: "ready",
          message: "Camera ready. Tap Start Scan and pan downward slowly.",
        },
      }));
    } catch (err) {
      const message = toErrorMessage(err);
      setState((prev) => ({
        ...prev,
        status: "error",
        error: message,
        isCameraActive: false,
      }));
      throw err;
    }
  }, [handleProgress]);

  const startScan = useCallback(async () => {
    if (typeof window === "undefined") return;

    try {
      const scanner = getScanner();
      if (!scanner.isActive()) {
        await startCamera();
      } else {
        scanner.updateOptions({
          ...optionsRef.current,
          onProgress: handleProgress,
        });
      }
      setState((prev) => ({
        ...prev,
        error: null,
        result: null,
      }));
      scannerRef.current?.startScanning();
    } catch (err) {
      const message = toErrorMessage(err);
      setState((prev) => ({
        ...prev,
        status: "error",
        error: message,
      }));
      throw err;
    }
  }, [getScanner, startCamera]);

  const finishScan = useCallback(async (): Promise<StitchResult | null> => {
    const scanner = scannerRef.current;
    if (!scanner) return null;

    setState((prev) => ({
      ...prev,
      status: "processing",
      error: null,
      progress: {
        ...prev.progress,
        status: "processing",
        message: "Encoding final receipt image...",
      },
    }));

    try {
      const result = await scanner.stopAndFinalize();
      setState((prev) => ({
        ...prev,
        status: "done",
        result,
        error: null,
        progress: {
          status: "done",
          framesProcessed: prev.progress.framesProcessed,
          framesAccepted: result.frameCount,
          currentHeight: result.height,
          progress: 1,
          message: "Done!",
        },
      }));
      return result;
    } catch (err) {
      const message = toErrorMessage(err);
      setState((prev) => ({
        ...prev,
        status: "error",
        error: message,
      }));
      throw err;
    }
  }, []);

  const scanVideoFile = useCallback(
    async (
      videoSource: File | Blob | string,
      videoOptions: Partial<VideoStitchOptions> = {}
    ): Promise<StitchResult | null> => {
      if (typeof window === "undefined") return null;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      // Stop live camera if running while processing a video file.
      if (scannerRef.current?.isActive()) {
        scannerRef.current.stopCamera();
      }

      setState({
        status: "initializing",
        error: null,
        isCameraActive: false,
        result: null,
        progress: {
          ...INITIAL_PROGRESS,
          status: "initializing",
          progress: 0,
          message: "Preparing video...",
        },
      });

      try {
        const result = await stitchReceiptVideo(videoSource, {
          ...optionsRef.current,
          ...videoOptions,
          signal: videoOptions.signal ?? controller.signal,
          onProgress: handleProgress,
        });

        setState((prev) => ({
          ...prev,
          status: "done",
          result,
          error: null,
          progress: {
            status: "done",
            framesProcessed: prev.progress.framesProcessed,
            framesAccepted: result.frameCount,
            currentHeight: result.height,
            progress: 1,
            message: "Done!",
          },
        }));

        return result;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          setState((prev) => ({
            ...prev,
            status: "idle",
            error: null,
            progress: INITIAL_PROGRESS,
          }));
          return null;
        }

        const message = toErrorMessage(err);
        setState((prev) => ({
          ...prev,
          status: "error",
          error: message,
        }));
        throw err;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [handleProgress]
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    scannerRef.current?.reset();

    const cameraActive = scannerRef.current?.isActive() ?? false;
    setState({
      status: cameraActive ? "ready" : "idle",
      error: null,
      result: null,
      isCameraActive: cameraActive,
      progress: {
        ...INITIAL_PROGRESS,
        status: cameraActive ? "ready" : "idle",
        message: cameraActive ? "Ready to scan." : undefined,
      },
    });
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      scannerRef.current?.stopCamera();
      scannerRef.current = null;
    };
  }, []);

  return {
    state,
    videoRef,
    startCamera,
    stopCamera,
    startScan,
    finishScan,
    scanVideoFile,
    reset,
  };
}
