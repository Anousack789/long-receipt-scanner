"use client";

import type { StitchResult } from "long-receipt-scanner";
import { ReceiptScanner } from "long-receipt-scanner/react";
import type { ScannerSettings } from "./SettingsPanel";

interface LiveCameraTabProps {
  settings: ScannerSettings;
  onResult: (result: StitchResult, sourceLabel: string) => void;
  onError: (message: string) => void;
}

export function LiveCameraTab({ settings, onResult, onError }: LiveCameraTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Live Camera Panning</h3>
          <p className="mt-1 text-sm text-slate-600">
            Renders{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
              {'<ReceiptScanner mode="camera" />'}
            </code>{" "}
            from{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
              long-receipt-scanner/react
            </code>
            . Hold the phone flat above the receipt and pan slowly downward.
          </p>
        </div>
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80">
          Requires HTTPS or localhost
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
        <ReceiptScanner
          mode="camera"
          format={settings.format}
          quality={settings.quality}
          outputWidth={settings.outputWidth}
          enhance={settings.enhance}
          onComplete={(result) => onResult(result, "Live Camera Scan")}
          onError={(err) => onError(err.message)}
        />
      </div>
    </div>
  );
}
