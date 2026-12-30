"use client";

import { useRef, useState } from "react";
import {
  stitchReceiptVideo,
  type StitchProgress,
  type StitchResult,
} from "long-receipt-scanner";
import type { ScannerSettings } from "./SettingsPanel";

interface VideoUploadTabProps {
  settings: ScannerSettings;
  onResult: (result: StitchResult, sourceLabel: string) => void;
  onError: (message: string) => void;
}

const FPS_OPTIONS = [2, 4, 6, 8] as const;

export function VideoUploadTab({ settings, onResult, onError }: VideoUploadTabProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fps, setFps] = useState<number>(4);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<StitchProgress | null>(null);

  const handleFileSelected = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
      onError("Please select a valid video file (.mp4, .mov, or .webm).");
      return;
    }
    setSelectedFile(file);
    setProgress(null);
  };

  const handleProcess = async () => {
    if (!selectedFile) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsProcessing(true);
    setProgress({
      status: "initializing",
      framesProcessed: 0,
      framesAccepted: 0,
      currentHeight: 0,
      progress: 0,
      message: "Loading video metadata…",
    });

    try {
      const result = await stitchReceiptVideo(selectedFile, {
        format: settings.format,
        quality: settings.quality,
        outputWidth: settings.outputWidth,
        enhance: settings.enhance,
        fps,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });

      onResult(result, `Video: ${selectedFile.name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setProgress({
          status: "idle",
          framesProcessed: 0,
          framesAccepted: 0,
          currentHeight: 0,
          message: "Video processing canceled.",
        });
        return;
      }
      const message =
        err instanceof Error ? err.message : "Failed to process uploaded video.";
      onError(message);
    } finally {
      abortRef.current = null;
      setIsProcessing(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const pct = Math.round(Math.min(1, Math.max(0, progress?.progress ?? 0)) * 100);

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-slate-900">Upload Panning Video</h3>
        <p className="mt-1 text-sm text-slate-600">
          Drop or pick a vertical panning video (<code>.mp4</code>, <code>.mov</code>,{" "}
          <code>.webm</code>). Uses reliable seek-based extraction via{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            stitchReceiptVideo()
          </code>
          .
        </p>
      </div>

      {/* Dropzone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isProcessing && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isProcessing) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (isProcessing) return;
          handleFileSelected(e.dataTransfer.files?.[0] ?? null);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
          isDragging
            ? "border-teal-500 bg-teal-50/70"
            : selectedFile
              ? "border-teal-300 bg-teal-50/30"
              : "border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50"
        } ${isProcessing ? "pointer-events-none opacity-60" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="hidden"
          onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
        />

        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-teal-600 shadow-sm ring-1 ring-slate-200">
          <svg
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.8}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"
            />
          </svg>
        </div>

        {selectedFile ? (
          <>
            <p className="text-sm font-semibold text-slate-900">{selectedFile.name}</p>
            <p className="mt-1 font-mono text-xs text-slate-500">
              {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Click or drop to replace
            </p>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-slate-800">
              Drop a receipt panning video here, or click to browse
            </p>
            <p className="mt-1 text-xs text-slate-500">Supports .mp4, .mov, and .webm</p>
          </>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-700">Extraction Rate:</span>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {FPS_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={isProcessing}
                onClick={() => setFps(opt)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                  fps === opt
                    ? "bg-white text-teal-700 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt} fps
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isProcessing ? (
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              disabled={!selectedFile}
              onClick={handleProcess}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Stitch Video
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {progress && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">
              {progress.message || `Status: ${progress.status}`}
            </span>
            <span className="font-mono font-semibold text-slate-900">{pct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-4 font-mono text-[11px] text-slate-500">
            <span>Processed: {progress.framesProcessed}</span>
            <span>Accepted: {progress.framesAccepted}</span>
            <span>Height: {progress.currentHeight} px</span>
          </div>
        </div>
      )}
    </div>
  );
}
