"use client";

import type { OutputFormat } from "long-receipt-scanner";

export interface ScannerSettings {
  format: OutputFormat;
  quality: number;
  outputWidth: number;
  enhance: boolean;
}

const WIDTH_OPTIONS = [600, 800, 1000, 1200] as const;

interface SettingsPanelProps {
  settings: ScannerSettings;
  onChange: (next: ScannerSettings) => void;
  disabled?: boolean;
}

export function SettingsPanel({ settings, onChange, disabled = false }: SettingsPanelProps) {
  const update = <K extends keyof ScannerSettings>(key: K, value: ScannerSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <section
      aria-label="Output settings"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Output Settings</h2>
          <p className="text-xs text-slate-500">Shared across camera, video, and synthetic modes</p>
        </div>
        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-medium text-teal-700 ring-1 ring-teal-200/70">
          {settings.format.toUpperCase()} • {settings.outputWidth}px
        </span>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Format */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">Output Format</label>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            {(["png", "jpeg"] as const).map((fmt) => {
              const active = settings.format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={disabled}
                  onClick={() => update("format", fmt)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wide transition ${
                    active
                      ? "bg-white text-teal-700 shadow-sm ring-1 ring-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  } disabled:opacity-50`}
                >
                  {fmt}
                </button>
              );
            })}
          </div>
        </div>

        {/* JPEG Quality */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="jpeg-quality" className="text-xs font-medium text-slate-700">
              JPEG Quality
            </label>
            <span
              className={`font-mono text-xs ${
                settings.format === "jpeg" ? "text-slate-900" : "text-slate-400"
              }`}
            >
              {Math.round(settings.quality * 100)}% ({settings.quality.toFixed(2)})
            </span>
          </div>
          <input
            id="jpeg-quality"
            type="range"
            min={0.5}
            max={1}
            step={0.05}
            value={settings.quality}
            disabled={disabled || settings.format !== "jpeg"}
            onChange={(e) => update("quality", parseFloat(e.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-600 disabled:cursor-not-allowed disabled:opacity-40"
          />
          <p className="text-[11px] text-slate-400">
            {settings.format === "jpeg"
              ? "Lower values reduce file size; 0.85–0.95 keeps text crisp."
              : "Switch to JPEG to adjust compression quality."}
          </p>
        </div>

        {/* Output Width */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">Output Width</label>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
            {WIDTH_OPTIONS.map((w) => {
              const active = settings.outputWidth === w;
              return (
                <button
                  key={w}
                  type="button"
                  disabled={disabled}
                  onClick={() => update("outputWidth", w)}
                  className={`rounded-lg py-1.5 text-xs font-semibold tabular-nums transition ${
                    active
                      ? "bg-white text-teal-700 shadow-sm ring-1 ring-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  } disabled:opacity-50`}
                >
                  {w}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400">Target width in px (800px recommended).</p>
        </div>

        {/* Enhance toggle */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-700">Enhance Receipt</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enhance}
            disabled={disabled}
            onClick={() => update("enhance", !settings.enhance)}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition disabled:opacity-50 ${
              settings.enhance
                ? "border-teal-300 bg-teal-50/70 text-teal-900"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <div>
              <div className="text-xs font-semibold">B&amp;W + Contrast</div>
              <div className="text-[11px] opacity-75">
                {settings.enhance ? "Enabled" : "Original color"}
              </div>
            </div>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                settings.enhance ? "bg-teal-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
                  settings.enhance ? "translate-x-4.5" : "translate-x-1"
                }`}
              />
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
