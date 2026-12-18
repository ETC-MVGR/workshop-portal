import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Clock, Lock, Minus, Rocket, ShieldCheck, Square, X } from "lucide-react";

interface WorkspaceBarProps {
  workshopTitle: string;
  startedAt: number;
  antigravityRunning: boolean;
  launchingAntigravity: boolean;
  onLaunchAntigravity: () => void;
  onManualLock: () => void;
}

export function WorkspaceBar({
  workshopTitle,
  startedAt,
  antigravityRunning,
  launchingAntigravity,
  onLaunchAntigravity,
  onManualLock,
}: WorkspaceBarProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [iconSelected, setIconSelected] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );
  const appWindow = getCurrentWindow();

  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      setClockText(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      );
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

      {/* Windows-style Desktop (shown when Antigravity is not docked yet) */}
      {!antigravityRunning ? (
        <div
          onClick={() => setIconSelected(false)}
          className="relative flex flex-1 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0d1b2a] via-[#1b3a5c] to-[#0f2942] select-none"
        >
          {/* Subtle Windows 11-style bloom */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_65%_35%,rgba(56,189,248,0.22),transparent_55%),radial-gradient(circle_at_25%_75%,rgba(99,102,241,0.22),transparent_50%)]" />

          {/* Desktop Icons Grid */}
          <div className="relative z-10 flex flex-col items-start gap-4 p-6">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIconSelected(true);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (!launchingAntigravity) {
                  onLaunchAntigravity();
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !launchingAntigravity) {
                  onLaunchAntigravity();
                }
              }}
              className={`group flex w-24 flex-col items-center gap-1.5 rounded-xl p-2.5 text-center transition-colors ${
                iconSelected
                  ? "bg-white/20 ring-1 ring-white/40"
                  : "hover:bg-white/10"
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-white shadow-lg">
                <Rocket className="h-6 w-6" />
              </div>
              <span className="text-xs font-semibold text-white drop-shadow">
                {launchingAntigravity ? "Opening..." : "Antigravity"}
              </span>
            </button>
          </div>

          {/* Center subtle hint */}
          <div className="pointer-events-none relative z-10 flex justify-center pb-4">
            <span className="rounded-full bg-black/30 px-4 py-1.5 text-xs font-medium text-white/75 backdrop-blur-sm">
              Double-click <strong className="text-white">Antigravity</strong> to open in full workspace mode
            </span>
          </div>

          {/* Windows-style Taskbar */}
          <div className="relative z-10 flex h-11 w-full items-center justify-between border-t border-white/10 bg-slate-950/75 px-4 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="grid h-7 w-7 grid-cols-2 gap-0.5 rounded-md bg-white/10 p-1.5">
                <span className="rounded-[1px] bg-sky-400" />
                <span className="rounded-[1px] bg-sky-400" />
                <span className="rounded-[1px] bg-sky-400" />
                <span className="rounded-[1px] bg-sky-400" />
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!launchingAntigravity) {
                    onLaunchAntigravity();
                  }
                }}
                title="Launch Antigravity"
                className="flex h-8 items-center gap-2 rounded-lg bg-white/10 px-2.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Rocket className="h-3.5 w-3.5 text-cyan-300" />
                <span>Antigravity</span>
              </button>
            </div>
            <div className="text-xs font-medium text-white/80">{clockText}</div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center bg-[#dce3ee]/60 text-xs font-semibold text-slate-400">
          Antigravity Ephemeral Runtime Active (Docked Full-Screen)
        </div>
      )}
    </div>
  );
}
