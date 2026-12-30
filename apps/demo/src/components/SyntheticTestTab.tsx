"use client";

import { useState } from "react";
import { stitchFrames, type StitchProgress, type StitchResult } from "long-receipt-scanner";
import { generateSyntheticReceiptFrames } from "@/lib/syntheticReceipt";
import type { ScannerSettings } from "./SettingsPanel";

interface SyntheticGroundTruth {
  dataUrl: string;
  width: number;
  height: number;
  label: string;
}

interface SyntheticTestTabProps {
  settings: ScannerSettings;
  onResult: (result: StitchResult, sourceLabel: string, groundTruth: SyntheticGroundTruth) => void;
  onError: (message: string) => void;
}

export function SyntheticTestTab({ settings, onResult, onError }: SyntheticTestTabProps) {
  const [itemCount, setItemCount] = useState(56);
  const [overlapPct, setOverlapPct] = useState(45);
  const [simulateJitter, setSimulateJitter] = useState(true);
  const [jitterPx, setJitterPx] = useState(14);
  const [includeDuplicate, setIncludeDuplicate] = useState(true);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<StitchProgress | null>(null);
  const [lastSummary, setLastSummary] = useState<{
    framesGenerated: number;
    framesAccepted: number;
    groundTruthHeight: number;
    maxAbsDx: number;
    totalAmount: number;
  } | null>(null);

  const estimatedHeight = Math.round(48 * 2 + 290 + itemCount * 36 + 260 + 165 + 120);

  const handleRun = async () => {
    setIsRunning(true);
    setProgress({
      status: "initializing",
      framesProcessed: 0,
      framesAccepted: 0,
      currentHeight: 0,
      message: "Generating synthetic thermal receipt canvas...",
    });

    try {
      // Yield one frame so the button loading state paints immediately
      await new Promise((resolve) => requestAnimationFrame(resolve));

      const bundle = generateSyntheticReceiptFrames({
        itemCount,
        width: settings.outputWidth,
        frameHeight: Math.round(settings.outputWidth * 0.68),
        overlapRatio: overlapPct / 100,
        simulateJitter,
        jitterPx,
        includeDuplicateFrame: includeDuplicate,
      });

      const stitched = await stitchFrames(bundle.frames, {
        format: settings.format,
        quality: settings.quality,
        outputWidth: settings.outputWidth,
        enhance: settings.enhance,
        onProgress: (p) => setProgress(p),
      });

      setLastSummary({
        framesGenerated: bundle.frames.length,
        framesAccepted: stitched.frameCount,
        groundTruthHeight: bundle.groundTruthHeight,
        maxAbsDx: bundle.maxAbsDx,
        totalAmount: bundle.totalAmount,
      });

      onResult(
        stitched,
        `Synthetic (${itemCount} items${simulateJitter ? ", jitter" : ""})`,
        {
          dataUrl: bundle.groundTruthDataUrl,
          width: bundle.groundTruthWidth,
          height: bundle.groundTruthHeight,
          label: "Original Unsliced Receipt",
        }
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to run synthetic receipt test.";
      onError(message);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Instant Desktop Synthetic Receipt Test
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Generates a realistic multi-item thermal receipt in your browser (~
            <span className="font-mono font-medium">{estimatedHeight}px</span> tall), slices it
            into overlapping simulated camera frames, feeds them into{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
              stitchFrames()
            </code>
            , and compares the result side-by-side against the original.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRun}
          disabled={isRunning}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRunning ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Stitching…
            </>
          ) : (
            <>
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z"
                />
              </svg>
              Run Synthetic Test
            </>
          )}
        </button>
      </div>

      {/* Simulation Controls */}
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="synth-items" className="font-medium text-slate-700">
              Line Items
            </label>
            <span className="font-mono font-semibold text-slate-900">{itemCount}</span>
          </div>
          <input
            id="synth-items"
            type="range"
            min={40}
            max={80}
            step={4}
            value={itemCount}
            disabled={isRunning}
            onChange={(e) => setItemCount(Number(e.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-600"
          />
          <p className="text-[11px] text-slate-500">40–80 items (~2.4k–3.9k px tall)</p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="synth-overlap" className="font-medium text-slate-700">
              Frame Overlap
            </label>
            <span className="font-mono font-semibold text-slate-900">{overlapPct}%</span>
          </div>
          <input
            id="synth-overlap"
            type="range"
            min={30}
            max={65}
            step={5}
            value={overlapPct}
            disabled={isRunning}
            onChange={(e) => setOverlapPct(Number(e.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-600"
          />
          <p className="text-[11px] text-slate-500">Higher overlap simulates slower panning</p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-medium text-slate-700">Simulated Hand Jitter</label>
            <span className="font-mono text-slate-600">
              {simulateJitter ? `±${jitterPx}px` : "Off"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSimulateJitter((v) => !v)}
              disabled={isRunning}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                simulateJitter
                  ? "bg-teal-600 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200"
              }`}
            >
              {simulateJitter ? "On" : "Off"}
            </button>
            <input
              aria-label="Jitter amount in pixels"
              type="range"
              min={4}
              max={24}
              step={2}
              value={jitterPx}
              disabled={isRunning || !simulateJitter}
              onChange={(e) => setJitterPx(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-600 disabled:opacity-40"
            />
          </div>
          <p className="text-[11px] text-slate-500">Random horizontal drift + speed variance</p>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700">Duplicate Frame Test</span>
          <button
            type="button"
            onClick={() => setIncludeDuplicate((v) => !v)}
            disabled={isRunning}
            className={`w-full rounded-lg px-3 py-1.5 text-left text-xs font-medium transition ${
              includeDuplicate
                ? "bg-teal-50 text-teal-800 ring-1 ring-teal-300"
                : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            {includeDuplicate ? "✓ Inject paused duplicate frame" : "Off — unique frames only"}
          </button>
          <p className="text-[11px] text-slate-500">Verifies paused frames are skipped</p>
        </div>
      </div>

      {/* Progress / last run summary */}
      {(progress || lastSummary) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <span
              className={`h-2 w-2 rounded-full ${
                isRunning
                  ? "animate-pulse bg-teal-500"
                  : progress?.status === "error"
                    ? "bg-rose-500"
                    : "bg-emerald-500"
              }`}
            />
            <span className="font-medium">
              {isRunning
                ? progress?.message || `Stitching frame ${progress?.framesProcessed ?? 0}…`
                : "Synthetic stitch completed"}
            </span>
          </div>

          {lastSummary && !isRunning && (
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-600">
              <span>
                Input: <strong className="text-slate-900">{lastSummary.framesGenerated}</strong> frames
              </span>
              <span>
                Accepted: <strong className="text-slate-900">{lastSummary.framesAccepted}</strong>
              </span>
              <span>
                Max dx: <strong className="text-slate-900">±{lastSummary.maxAbsDx}px</strong>
              </span>
              <span>
                Receipt total:{" "}
                <strong className="text-slate-900">${lastSummary.totalAmount.toFixed(2)}</strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
