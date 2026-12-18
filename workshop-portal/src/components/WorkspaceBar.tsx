import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Clock, Lock, Minus, ShieldCheck, Square, X } from "lucide-react";

interface WorkspaceBarProps {
  workshopTitle: string;
  startedAt: number;
  onManualLock: () => void;
}

export function WorkspaceBar({
  workshopTitle,
  startedAt,
  onManualLock,
}: WorkspaceBarProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const appWindow = getCurrentWindow();

  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="flex h-full w-full flex-col bg-[#e6ecf4]">
      {/* Persistent 48px Top Bar framing the docked Antigravity window */}
      <header
        data-tauri-drag-region
        className="flex h-12 w-full shrink-0 items-center justify-between border-b border-white/70 bg-[#e9eff7] px-4 shadow-sm"
      >
        <div data-tauri-drag-region className="flex items-center gap-3">
          <div className="sft-pill-3d flex h-7 w-7 items-center justify-center rounded-lg text-emerald-600">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="text-xs font-extrabold tracking-wide text-slate-800">
            {workshopTitle}
          </span>
          <span className="sft-pill-3d rounded-full px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
            EPHEMERAL SESSION ACTIVE
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="sft-well-3d flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-slate-700">
            <Clock className="h-3.5 w-3.5 text-indigo-600" />
            <span>
              {mins}:{secs}
            </span>
          </div>

          <button
            type="button"
            onClick={onManualLock}
            className="sft-btn-3d flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-rose-600"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock & Wipe</span>
          </button>

          <div className="ml-1 flex items-center gap-1">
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
              className="sft-btn-3d flex h-7 w-7 items-center justify-center rounded-lg text-rose-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Docked host area — native Antigravity window renders directly inside this region */}
      <div className="flex flex-1 items-center justify-center bg-[#dce3ee]/60 text-xs font-semibold text-slate-400">
        Antigravity Ephemeral Runtime Active (Docked)
      </div>
    </div>
  );
}
