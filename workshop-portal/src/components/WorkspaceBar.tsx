import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Clock,
  FolderOpen,
  Lock,
  Minus,
  Rocket,
  ShieldCheck,
  Square,
  Wifi,
  X,
} from "lucide-react";

interface WorkspaceBarProps {
  workshopTitle: string;
  startedAt: number;
  antigravityRunning: boolean;
  antigravityMinimized: boolean;
  launchingAntigravity: boolean;
  onLaunchAntigravity: () => void;
  onTaskbarToggleAntigravity: () => void;
  onManualLock: () => void;
}

export function WorkspaceBar({
  workshopTitle,
  startedAt,
  antigravityRunning,
  antigravityMinimized,
  launchingAntigravity,
  onLaunchAntigravity,
  onTaskbarToggleAntigravity,
  onManualLock,
}: WorkspaceBarProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [selectedIcon, setSelectedIcon] = useState<"agy" | "info" | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const appWindow = getCurrentWindow();

  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      setNow(new Date());
    }, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");
  const timeText = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateText = now.toLocaleDateString([], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const handleLaunch = () => {
    setStartOpen(false);
    if (!launchingAntigravity) {
      onLaunchAntigravity();
    }
  };

  return (
    <div
      onClick={() => {
        setSelectedIcon(null);
        setStartOpen(false);
      }}
      className="relative flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#0a1324] select-none"
    >
      {/* Windows 11-style Bloom Wallpaper (always behind native Antigravity window) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 60% at 65% 30%, rgba(37, 99, 235, 0.38), transparent 70%), radial-gradient(ellipse 60% 55% at 25% 75%, rgba(14, 165, 233, 0.28), transparent 65%), linear-gradient(155deg, #091120 0%, #102340 50%, #091529 100%)",
        }}
      />

      {/* Desktop Icons Column */}
      <div className="relative z-10 flex flex-1 flex-col items-start gap-3 p-5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedIcon("agy");
            setStartOpen(false);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleLaunch();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleLaunch();
          }}
          className={`flex w-24 flex-col items-center gap-1.5 rounded-xl p-2.5 text-center transition-colors ${
            selectedIcon === "agy"
              ? "bg-white/20 ring-1 ring-white/40"
              : "hover:bg-white/10"
          }`}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-400 text-white shadow-[0_8px_20px_rgba(37,99,235,0.45)] ring-1 ring-white/25">
            <Rocket className="h-6 w-6" />
          </div>
          <span className="text-xs font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
            Antigravity
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedIcon("info");
            setStartOpen(false);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setInfoOpen((v) => !v);
          }}
          className={`flex w-24 flex-col items-center gap-1.5 rounded-xl p-2.5 text-center transition-colors ${
            selectedIcon === "info"
              ? "bg-white/20 ring-1 ring-white/40"
              : "hover:bg-white/10"
          }`}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_8px_20px_rgba(245,158,11,0.35)] ring-1 ring-white/25">
            <FolderOpen className="h-6 w-6" />
          </div>
          <span className="text-xs font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
            Lab Info
          </span>
        </button>
      </div>

      {/* Floating Lab Info Window */}
      {infoOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-12 left-36 z-20 w-80 rounded-2xl border border-white/15 bg-slate-900/88 p-4 text-white shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="text-xs font-bold">Ephemeral Lab Sandbox</span>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            Double-click <strong className="text-white">Antigravity</strong> or click it on the bottom taskbar to open, minimize, or restore it. All session data stays isolated and wipes on lock or exit.
          </p>
        </div>
      )}

      {/* Launching Overlay */}
      {launchingAntigravity && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35 backdrop-blur-xs">
          <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-slate-900/90 px-6 py-4 text-sm font-semibold text-white shadow-2xl">
            <Rocket className="h-5 w-5 animate-pulse text-cyan-300" />
            <span>Opening Antigravity...</span>
          </div>
        </div>
      )}

      {/* Windows 11-style Start Menu Popup */}
      {startOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-14 left-1/2 z-30 w-80 -translate-x-1/2 rounded-2xl border border-white/15 bg-slate-900/90 p-4 text-white shadow-2xl backdrop-blur-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">Pinned Apps</span>
            <span className="text-[11px] text-slate-400">{workshopTitle}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleLaunch}
              className="flex flex-col items-center gap-1.5 rounded-xl p-2.5 hover:bg-white/10"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 text-white">
                <Rocket className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-medium">Antigravity</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInfoOpen(true);
                setStartOpen(false);
              }}
              className="flex flex-col items-center gap-1.5 rounded-xl p-2.5 hover:bg-white/10"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white">
                <FolderOpen className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-medium">Lab Info</span>
            </button>
            <button
              type="button"
              onClick={onManualLock}
              className="flex flex-col items-center gap-1.5 rounded-xl p-2.5 hover:bg-rose-500/20"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/25 text-rose-300">
                <Lock className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-medium text-rose-200">Lock Lab</span>
            </button>
          </div>
        </div>
      )}

      {/* Persistent Windows 11-style Bottom Taskbar (always pinned at bottom!) */}
      <footer
        data-tauri-drag-region
        className="relative z-20 flex h-12 w-full shrink-0 items-center justify-between border-t border-white/15 bg-slate-950/85 px-3 text-white backdrop-blur-2xl"
      >
        {/* Left: Workshop Badge & Session Timer */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="hidden text-[11px] font-bold text-slate-200 md:inline">
            {workshopTitle}
          </span>
          <div className="flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-bold text-slate-200">
            <Clock className="h-3 w-3 text-cyan-300" />
            <span>
              {mins}:{secs}
            </span>
          </div>
        </div>

        {/* Center: Start + Antigravity Taskbar Button */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setStartOpen((v) => !v);
            }}
            title="Start"
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
              startOpen ? "bg-white/20" : "hover:bg-white/10"
            }`}
          >
            <div className="grid h-4 w-4 grid-cols-2 gap-0.5">
              <span className="rounded-[1px] bg-sky-400" />
              <span className="rounded-[1px] bg-sky-400" />
              <span className="rounded-[1px] bg-sky-400" />
              <span className="rounded-[1px] bg-sky-400" />
            </div>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setStartOpen(false);
              onTaskbarToggleAntigravity();
            }}
            title={
              !antigravityRunning
                ? "Open Antigravity"
                : antigravityMinimized
                ? "Restore Antigravity"
                : "Minimize Antigravity"
            }
            className={`relative flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-white transition ${
              antigravityRunning && !antigravityMinimized
                ? "bg-white/20 ring-1 ring-white/20"
                : "bg-white/8 hover:bg-white/18"
            }`}
          >
            <Rocket className="h-4 w-4 text-cyan-300" />
            <span>Antigravity</span>
            {antigravityRunning && (
              <span
                className={`absolute bottom-0.5 left-1/2 h-0.5 -translate-x-1/2 rounded-full bg-cyan-300 transition-all ${
                  antigravityMinimized
                    ? "w-2 opacity-80"
                    : "w-5 shadow-[0_0_6px_rgba(103,232,249,0.95)]"
                }`}
              />
            )}
          </button>
        </div>

        {/* Right: Lock & Wipe + System Tray + Window Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onManualLock();
            }}
            className="flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 transition hover:bg-rose-500/35"
          >
            <Lock className="h-3 w-3" />
            <span className="hidden sm:inline">Lock</span>
          </button>

          <Wifi className="hidden h-3.5 w-3.5 text-slate-300 sm:block" />

          <div className="hidden flex-col items-end leading-tight sm:flex">
            <span className="text-[11px] font-semibold">{timeText}</span>
            <span className="text-[10px] text-slate-400">{dateText}</span>
          </div>

          <div className="ml-1 flex items-center gap-0.5 border-l border-white/10 pl-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void appWindow.minimize();
              }}
              aria-label="Minimize Portal"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void appWindow.toggleMaximize();
              }}
              aria-label="Maximize Portal"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void appWindow.close();
              }}
              aria-label="Close Portal"
              className="flex h-7 w-7 items-center justify-center rounded-md text-rose-300 hover:bg-rose-500/30 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
