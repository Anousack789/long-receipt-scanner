"use client";

import { useState } from "react";
import type { StitchResult } from "long-receipt-scanner";
import { LiveCameraTab } from "./LiveCameraTab";
import { ResultInspector } from "./ResultInspector";
import { SettingsPanel, type ScannerSettings } from "./SettingsPanel";
import { SyntheticTestTab } from "./SyntheticTestTab";
import { VideoUploadTab } from "./VideoUploadTab";

type ActiveTab = "synthetic" | "video" | "camera";

interface GroundTruthState {
  dataUrl: string;
  width: number;
  height: number;
  label?: string;
}

const TABS: ReadonlyArray<{ id: ActiveTab; label: string; badge?: string }> = [
  { id: "synthetic", label: "Synthetic Long Receipt Test", badge: "Instant" },
  { id: "video", label: "Upload Video" },
  { id: "camera", label: "Live Camera" },
];

export function DemoWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("synthetic");
  const [settings, setSettings] = useState<ScannerSettings>({
    format: "png",
    quality: 0.9,
    outputWidth: 800,
    enhance: false,
  });

  const [result, setResult] = useState<StitchResult | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string | undefined>(undefined);
  const [groundTruth, setGroundTruth] = useState<GroundTruthState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleResult = (
    nextResult: StitchResult,
    label: string,
    nextGroundTruth?: GroundTruthState
  ) => {
    setErrorMessage(null);
    setResult(nextResult);
    setSourceLabel(label);
    setGroundTruth(nextGroundTruth ?? null);
  };

  const handleError = (message: string) => {
    setErrorMessage(message);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:py-10">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200/80">
            <span className="h-2 w-2 rounded-full bg-teal-500" />
            long-receipt-scanner v0.1.0
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Long Receipt Scanner Demo
          </h1>
          <p className="max-w-2xl text-sm text-slate-600">
            Client-side vertical panning stitcher with Normalized Cross-Correlation tracking,
            seam feathering, optional receipt enhancement, and pure-JS PNG/JPEG encoding.
          </p>
        </div>
      </header>

      {/* Shared settings */}
      <SettingsPanel settings={settings} onChange={setSettings} />

      {/* Error banner */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div>
            <strong className="font-semibold">Error: </strong>
            {errorMessage}
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mode tabs card */}
      <main className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div
          role="tablist"
          aria-label="Scanner modes"
          className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 p-2"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setErrorMessage(null);
                }}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-white text-teal-700 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      active ? "bg-teal-100 text-teal-800" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6">
          {activeTab === "synthetic" && (
            <SyntheticTestTab
              settings={settings}
              onResult={handleResult}
              onError={handleError}
            />
          )}
          {activeTab === "video" && (
            <VideoUploadTab
              settings={settings}
              onResult={(r, label) => handleResult(r, label)}
              onError={handleError}
            />
          )}
          {activeTab === "camera" && (
            <LiveCameraTab
              settings={settings}
              onResult={(r, label) => handleResult(r, label)}
              onError={handleError}
            />
          )}
        </div>
      </main>

      {/* Result Inspector */}
      <ResultInspector
        result={result}
        sourceLabel={sourceLabel}
        groundTruth={groundTruth}
        onClear={() => {
          setResult(null);
          setSourceLabel(undefined);
          setGroundTruth(null);
        }}
      />
    </div>
  );
}
