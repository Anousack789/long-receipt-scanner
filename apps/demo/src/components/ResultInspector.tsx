"use client";

import { useState } from "react";
import type { StitchResult } from "long-receipt-scanner";

interface GroundTruthPreview {
  dataUrl: string;
  width: number;
  height: number;
  label?: string;
}

interface ResultInspectorProps {
  result: StitchResult | null;
  sourceLabel?: string;
  groundTruth?: GroundTruthPreview | null;
  onClear?: () => void;
}

type ZoomLevel = "fit" | 50 | 100 | 150;

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function ResultInspector({
  result,
  sourceLabel,
  groundTruth,
  onClear,
}: ResultInspectorProps) {
  const [zoom, setZoom] = useState<ZoomLevel>("fit");
  const [showSideBySide, setShowSideBySide] = useState(true);

  if (!result) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.8}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
        </div>
        <h3 className="text-sm font-semibold text-slate-700">No stitched receipt yet</h3>
        <p className="mt-1 text-xs text-slate-500">
          Run the instant synthetic test, upload a panning video, or finish a live camera scan to
          inspect the output here.
        </p>
      </section>
    );
  }

  const fileExt = result.format === "jpeg" ? "jpg" : "png";
  const downloadFilename = `stitched-receipt-${result.width}x${result.height}.${fileExt}`;

  const heightDelta = groundTruth ? result.height - groundTruth.height : null;
  const heightDeltaPct =
    groundTruth && groundTruth.height > 0
      ? ((result.height - groundTruth.height) / groundTruth.height) * 100
      : null;

  const imageWidthStyle =
    zoom === "fit"
      ? "100%"
      : `${Math.max(120, Math.round((result.width * zoom) / 100))}px`;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Result Inspector</h2>
            {sourceLabel && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                {sourceLabel}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Pure-JS encoded {result.format.toUpperCase()} — bypasses mobile canvas height limits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={result.dataUrl}
            download={downloadFilename}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            Download {result.format.toUpperCase()}
          </a>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCell label="Dimensions" value={`${result.width} × ${result.height} px`} />
        <MetricCell label="File Size" value={formatKb(result.blob.size)} />
        <MetricCell label="Frames Stitched" value={String(result.frameCount)} />
        <MetricCell label="Processing Time" value={`${Math.round(result.durationMs)} ms`} />
        <MetricCell label="Format" value={result.format.toUpperCase()} />
        <MetricCell
          label={groundTruth ? "Height vs Truth" : "Aspect Ratio"}
          value={
            groundTruth && heightDelta !== null && heightDeltaPct !== null
              ? `${heightDelta >= 0 ? "+" : ""}${heightDelta}px (${heightDeltaPct >= 0 ? "+" : ""}${heightDeltaPct.toFixed(1)}%)`
              : `1 : ${(result.height / Math.max(1, result.width)).toFixed(2)}`
          }
          highlight={
            groundTruth && heightDeltaPct !== null
              ? Math.abs(heightDeltaPct) <= 6
                ? "good"
                : "warn"
              : undefined
          }
        />
      </div>

      {/* Viewer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Zoom
          </span>
          {(["fit", 50, 100, 150] as const).map((level) => (
            <button
              key={String(level)}
              type="button"
              onClick={() => setZoom(level)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                zoom === level
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              {level === "fit" ? "Fit" : `${level}%`}
            </button>
          ))}
        </div>

        {groundTruth && (
          <button
            type="button"
            onClick={() => setShowSideBySide((v) => !v)}
            className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100"
          >
            {showSideBySide ? "Hide Ground Truth" : "Compare Side-by-Side"}
          </button>
        )}
      </div>

      {/* Scrollable receipt stage */}
      <div className="receipt-stage max-h-[680px] overflow-auto p-5">
        <div
          className={`mx-auto grid gap-6 ${
            groundTruth && showSideBySide ? "max-w-5xl md:grid-cols-2" : "max-w-3xl"
          }`}
        >
          {groundTruth && showSideBySide && (
            <figure className="flex flex-col items-center">
              <figcaption className="mb-2.5 flex w-full items-center justify-between rounded-lg bg-white/90 px-3 py-1.5 text-xs shadow-sm">
                <span className="font-semibold text-slate-700">
                  {groundTruth.label ?? "Ground Truth Receipt"}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {groundTruth.width} × {groundTruth.height} px
                </span>
              </figcaption>
              <div className="w-full overflow-x-auto text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={groundTruth.dataUrl}
                  alt="Ground truth synthetic receipt"
                  style={{ width: imageWidthStyle, maxWidth: zoom === "fit" ? "100%" : "none" }}
                  className="receipt-shadow mx-auto inline-block rounded-sm bg-white"
                />
              </div>
            </figure>
          )}

          <figure className="flex flex-col items-center">
            <figcaption className="mb-2.5 flex w-full items-center justify-between rounded-lg bg-white/90 px-3 py-1.5 text-xs shadow-sm">
              <span className="font-semibold text-teal-700">Stitched Output</span>
              <span className="font-mono text-[11px] text-slate-500">
                {result.width} × {result.height} px
              </span>
            </figcaption>
            <div className="w-full overflow-x-auto text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={result.dataUrl}
                alt="Stitched long receipt output"
                style={{ width: imageWidthStyle, maxWidth: zoom === "fit" ? "100%" : "none" }}
                className="receipt-shadow mx-auto inline-block rounded-sm bg-white"
              />
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}

function MetricCell({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: "good" | "warn";
}) {
  const valueClass =
    highlight === "good"
      ? "text-emerald-700"
      : highlight === "warn"
        ? "text-amber-700"
        : "text-slate-900";

  return (
    <div className="bg-white px-4 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}
