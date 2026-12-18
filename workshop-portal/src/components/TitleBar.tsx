import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X, ShieldCheck, Wifi, WifiOff } from "lucide-react";

interface TitleBarProps {
  workshopTitle: string;
  connected: boolean;
  status: "OPEN" | "LOCKED";
}

export function TitleBar({ workshopTitle, connected, status }: TitleBarProps) {
  const appWindow = getCurrentWindow();

  return (
    <header
      data-tauri-drag-region
      className="flex h-12 w-full shrink-0 items-center justify-between border-b border-white/60 bg-[#e9eff7]/90 px-4 backdrop-blur-md"
    >
      <div data-tauri-drag-region className="flex items-center gap-3">
        <div className="sft-pill-3d flex h-8 w-8 items-center justify-center rounded-xl text-indigo-600">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div data-tauri-drag-region className="flex flex-col leading-tight">
          <span className="text-xs font-bold tracking-wide text-slate-800">
            WorkshopPortal
          </span>
          <span className="text-[11px] font-medium text-slate-500">
            {workshopTitle}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="sft-pill-3d flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold">
          {connected ? (
            <>
              <Wifi className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-slate-600">Firebase Synced</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-amber-600" />
              <span className="text-amber-700">Connecting...</span>
            </>
          )}
        </div>

        <div
          className={`sft-pill-3d flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
            status === "OPEN" ? "text-emerald-700" : "text-rose-700"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              status === "OPEN"
                ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]"
            }`}
          />
          {status === "OPEN" ? "WORKSHOP OPEN" : "EXAM LOCKED"}
        </div>

        <div className="ml-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => appWindow.minimize()}
            aria-label="Minimize"
            className="sft-btn-3d flex h-7 w-7 items-center justify-center rounded-lg text-slate-600"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => appWindow.toggleMaximize()}
            aria-label="Maximize"
            className="sft-btn-3d flex h-7 w-7 items-center justify-center rounded-lg text-slate-600"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => appWindow.close()}
            aria-label="Close"
            className="sft-btn-3d flex h-7 w-7 items-center justify-center rounded-lg text-rose-600 hover:text-rose-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
