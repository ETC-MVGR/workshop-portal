import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Clock,
  FolderOpen,
  Globe,
  Lock,
  Minus,
  Package,
  Rocket,
  ShieldCheck,
  Square,
  Terminal,
  Wifi,
  X,
} from "lucide-react";
import clayWallpaper from "../assets/clay-wallpaper.jpg";
import { LabStoreModal } from "./LabStoreModal";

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
  const [selectedIcon, setSelectedIcon] = useState<
    "agy" | "terminal" | "browser" | "store" | "info" | null
  >(null);
  const [startOpen, setStartOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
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
    setStoreOpen(false);
    if (!launchingAntigravity) {
      onLaunchAntigravity();
    }
  };

  const openStore = () => {
    setStartOpen(false);
    setInfoOpen(false);
    setStoreOpen(true);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  };

  const handleLaunchTerminal = () => {
    setStartOpen(false);
    void invoke("launch_scoped_terminal")
      .then(() => showToast("Opened isolated Terminal in workspace/"))
      .catch((err) => showToast(String(err)));
  };

  const handleLaunchBrowser = () => {
    setStartOpen(false);
    void invoke("launch_isolated_browser", { url: null })
      .then(() => showToast("Opened isolated Lab Browser"))
      .catch((err) => showToast(String(err)));
  };

  return (
    <div
      onClick={() => {
        setSelectedIcon(null);
        setStartOpen(false);
      }}
      className="relative flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#dde6f5] select-none"
    >
      {/* Soft Claymorphism Desktop Wallpaper */}
      <img
        src={clayWallpaper}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-[#dde6f5]/25" />

      {/* Desktop Icons Column (Soft Claymorphism Tiles) */}
      <div className="relative z-10 flex flex-1 flex-col items-start gap-3 p-6">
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
          className={`flex w-24 flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${
            selectedIcon === "agy"
              ? "bg-white/60 ring-1 ring-white/90 shadow-[0_8px_20px_rgba(30,58,95,0.12)] backdrop-blur-md"
              : "hover:bg-white/35 hover:backdrop-blur-sm"
          }`}
        >
          <div className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#7384ff] via-[#4f5be8] to-[#3b4fe4] text-white shadow-[0_10px_22px_rgba(59,79,228,0.34),inset_2px_2px_3px_rgba(255,255,255,0.45)]">
            <Rocket className="h-6 w-6" />
          </div>
          <span className="text-[11px] font-extrabold text-[#1e293b] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]">
            Antigravity
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedIcon("terminal");
            setStartOpen(false);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleLaunchTerminal();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleLaunchTerminal();
          }}
          className={`flex w-24 flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${
            selectedIcon === "terminal"
              ? "bg-white/60 ring-1 ring-white/90 shadow-[0_8px_20px_rgba(30,58,95,0.12)] backdrop-blur-md"
              : "hover:bg-white/35 hover:backdrop-blur-sm"
          }`}
        >
          <div className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#475569] via-[#334155] to-[#1e293b] text-white shadow-[0_10px_22px_rgba(30,41,59,0.30),inset_2px_2px_3px_rgba(255,255,255,0.28)]">
            <Terminal className="h-6 w-6" />
          </div>
          <span className="text-[11px] font-extrabold text-[#1e293b] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]">
            Terminal
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedIcon("browser");
            setStartOpen(false);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleLaunchBrowser();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleLaunchBrowser();
          }}
          className={`flex w-24 flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${
            selectedIcon === "browser"
              ? "bg-white/60 ring-1 ring-white/90 shadow-[0_8px_20px_rgba(30,58,95,0.12)] backdrop-blur-md"
              : "hover:bg-white/35 hover:backdrop-blur-sm"
          }`}
        >
          <div className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#60a5fa] via-[#3b82f6] to-[#2563eb] text-white shadow-[0_10px_22px_rgba(37,99,235,0.30),inset_2px_2px_3px_rgba(255,255,255,0.45)]">
            <Globe className="h-6 w-6" />
          </div>
          <span className="text-[11px] font-extrabold text-[#1e293b] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]">
            Lab Browser
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedIcon("store");
            setStartOpen(false);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            openStore();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") openStore();
          }}
          className={`flex w-24 flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${
            selectedIcon === "store"
              ? "bg-white/60 ring-1 ring-white/90 shadow-[0_8px_20px_rgba(30,58,95,0.12)] backdrop-blur-md"
              : "hover:bg-white/35 hover:backdrop-blur-sm"
          }`}
        >
          <div className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#7ad8c9] via-[#2ab3a6] to-[#0d9488] text-white shadow-[0_10px_22px_rgba(13,148,136,0.32),inset_2px_2px_3px_rgba(255,255,255,0.45)]">
            <Package className="h-6 w-6" />
          </div>
          <span className="text-[11px] font-extrabold text-[#1e293b] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]">
            Lab Store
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
          className={`flex w-24 flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${
            selectedIcon === "info"
              ? "bg-white/60 ring-1 ring-white/90 shadow-[0_8px_20px_rgba(30,58,95,0.12)] backdrop-blur-md"
              : "hover:bg-white/35 hover:backdrop-blur-sm"
          }`}
        >
          <div className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#fcd385] via-[#f59e0b] to-[#d97706] text-white shadow-[0_10px_22px_rgba(217,119,6,0.30),inset_2px_2px_3px_rgba(255,255,255,0.45)]">
            <FolderOpen className="h-6 w-6" />
          </div>
          <span className="text-[11px] font-extrabold text-[#1e293b] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]">
            Lab Info
          </span>
        </button>
      </div>

      {/* Hybrid Phase 1: Lab Store & GitHub Downloader Modal */}
      {storeOpen && (
        <LabStoreModal
          onClose={() => setStoreOpen(false)}
          onLaunchAntigravity={handleLaunch}
        />
      )}

      {/* Floating Clay Lab Info Window */}
      {infoOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-12 left-36 z-20 w-80 rounded-[26px] border border-white/85 bg-[#f4f8fd]/92 p-5 text-[#0f172a] shadow-[0_20px_48px_rgba(30,58,95,0.18),inset_1.5px_1.5px_2px_rgba(255,255,255,0.95)] backdrop-blur-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200/70 pb-2.5">
            <span className="text-xs font-extrabold">Ephemeral Lab Sandbox</span>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="rounded-lg p-1 text-slate-500 hover:bg-white/70 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-3 text-xs leading-relaxed font-medium text-[#475569]">
            Double-click <strong className="text-[#0f172a]">Antigravity</strong> to
            open or toggle it from the taskbar. Open{" "}
            <strong className="text-[#0f172a]">Lab Store</strong> to pull starter
            repos and files straight from GitHub into your isolated workspace.
          </p>
        </div>
      )}

      {/* Launching Overlay */}
      {launchingAntigravity && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#dde6f5]/35 backdrop-blur-xs">
          <div className="flex items-center gap-3 rounded-3xl border border-white/90 bg-[#f7faff]/95 px-6 py-4 text-sm font-extrabold text-[#0f172a] shadow-[0_18px_40px_rgba(30,58,95,0.18)]">
            <Rocket className="h-5 w-5 animate-pulse text-[#3b4fe4]" />
            <span>Opening Antigravity...</span>
          </div>
        </div>
      )}

      {/* Soft Clay Start Menu Popup */}
      {startOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-15 left-1/2 z-30 w-84 -translate-x-1/2 rounded-[28px] border border-white/90 bg-[#f3f7fd]/92 p-4 text-[#0f172a] shadow-[0_24px_56px_rgba(30,58,95,0.22),inset_2px_2px_3px_rgba(255,255,255,0.95)] backdrop-blur-2xl"
        >
          <div className="mb-3 flex items-center justify-between px-1">
            <span className="text-xs font-extrabold text-[#334155]">Pinned Apps</span>
            <span className="text-[11px] font-medium text-[#64748b]">{workshopTitle}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleLaunch}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 hover:bg-white/75"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7384ff] to-[#3b4fe4] text-white shadow-sm">
                <Rocket className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-bold">Antigravity</span>
            </button>
            <button
              type="button"
              onClick={handleLaunchTerminal}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 hover:bg-white/75"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#475569] to-[#1e293b] text-white shadow-sm">
                <Terminal className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-bold">Terminal</span>
            </button>
            <button
              type="button"
              onClick={handleLaunchBrowser}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 hover:bg-white/75"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#60a5fa] to-[#2563eb] text-white shadow-sm">
                <Globe className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-bold">Browser</span>
            </button>
            <button
              type="button"
              onClick={openStore}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 hover:bg-white/75"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7ad8c9] to-[#0d9488] text-white shadow-sm">
                <Package className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-bold">Lab Store</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInfoOpen(true);
                setStartOpen(false);
              }}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 hover:bg-white/75"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#fcd385] to-[#d97706] text-white shadow-sm">
                <FolderOpen className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-bold">Lab Info</span>
            </button>
            <button
              type="button"
              onClick={onManualLock}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 hover:bg-rose-50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#fb7185] to-[#dc2626] text-white shadow-sm">
                <Lock className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-bold text-[#b91c1c]">Lock Lab</span>
            </button>
          </div>
        </div>
      )}

      {/* Subtle Clay Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed bottom-16 left-1/2 z-40 -translate-x-1/2 rounded-2xl border border-white/90 bg-[#f6f9fe]/95 px-4 py-2 text-xs font-bold text-[#0f172a] shadow-[0_12px_28px_rgba(30,58,95,0.18)] backdrop-blur-xl">
          {toast}
        </div>
      )}

      {/* Persistent Windows 11-style Frosted Clay Bottom Taskbar */}
      <footer
        data-tauri-drag-region
        className="relative z-20 flex h-12 w-full shrink-0 items-center justify-between border-t border-white/85 bg-[#f2f6fc]/82 px-3 text-[#0f172a] shadow-[0_-8px_24px_rgba(30,58,95,0.08)] backdrop-blur-2xl"
      >
        {/* Left: Workshop Badge & Session Timer */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#ecfdf5] text-[#059669] shadow-[inset_1px_1px_2px_rgba(255,255,255,0.9)]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="hidden text-[11px] font-extrabold text-[#1e293b] md:inline">
            {workshopTitle}
          </span>
          <div className="flex items-center gap-1 rounded-xl bg-[#e3eaf5] px-2.5 py-1 text-[11px] font-bold text-[#334155] shadow-[inset_2px_2px_4px_rgba(30,58,95,0.08),inset_-2px_-2px_4px_rgba(255,255,255,0.9)]">
            <Clock className="h-3 w-3 text-[#3b4fe4]" />
            <span>
              {mins}:{secs}
            </span>
          </div>
        </div>

        {/* Center: Start + Antigravity + Lab Store */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setStartOpen((v) => !v);
            }}
            title="Start"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
              startOpen
                ? "bg-white/90 shadow-[3px_4px_8px_rgba(30,58,95,0.12)]"
                : "hover:bg-white/65"
            }`}
          >
            <div className="grid h-4 w-4 grid-cols-2 gap-0.5">
              <span className="rounded-[2px] bg-[#3b4fe4]" />
              <span className="rounded-[2px] bg-[#6366f1]" />
              <span className="rounded-[2px] bg-[#0ea5e9]" />
              <span className="rounded-[2px] bg-[#2ab3a6]" />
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
            className={`relative flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-bold transition ${
              antigravityRunning && !antigravityMinimized
                ? "bg-white/95 text-[#3b4fe4] shadow-[3px_5px_10px_rgba(30,58,95,0.12)]"
                : "bg-white/55 text-[#334155] hover:bg-white/85"
            }`}
          >
            <Rocket className="h-4 w-4 text-[#3b4fe4]" />
            <span>Antigravity</span>
            {antigravityRunning && (
              <span
                className={`absolute bottom-0.5 left-1/2 h-0.5 -translate-x-1/2 rounded-full bg-[#3b4fe4] transition-all ${
                  antigravityMinimized ? "w-2 opacity-70" : "w-5"
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleLaunchTerminal();
            }}
            title="Open Isolated Terminal"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/55 text-[#334155] transition hover:bg-white/85"
          >
            <Terminal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleLaunchBrowser();
            }}
            title="Open Isolated Lab Browser"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/55 text-[#2563eb] transition hover:bg-white/85"
          >
            <Globe className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setStartOpen(false);
              setStoreOpen((v) => !v);
            }}
            title="Lab Store & GitHub Downloads"
            className={`relative flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
              storeOpen
                ? "bg-white/95 text-[#0d9488] shadow-[3px_5px_10px_rgba(30,58,95,0.12)]"
                : "bg-white/55 text-[#334155] hover:bg-white/85"
            }`}
          >
            <Package className="h-4 w-4 text-[#0d9488]" />
            <span className="hidden sm:inline">Store</span>
          </button>
        </div>

        {/* Right: Lock + System Tray + Window Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onManualLock();
            }}
            className="flex items-center gap-1 rounded-xl bg-[#fef2f2] px-2.5 py-1.5 text-[11px] font-bold text-[#dc2626] ring-1 ring-[#dc2626]/15 transition hover:bg-[#fee2e2]"
          >
            <Lock className="h-3 w-3" />
            <span className="hidden sm:inline">Lock</span>
          </button>

          <Wifi className="hidden h-3.5 w-3.5 text-[#475569] sm:block" />

          <div className="hidden flex-col items-end leading-tight sm:flex">
            <span className="text-[11px] font-bold text-[#0f172a]">{timeText}</span>
            <span className="text-[10px] font-medium text-[#64748b]">{dateText}</span>
          </div>

          <div className="ml-1 flex items-center gap-0.5 border-l border-slate-300/60 pl-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void appWindow.minimize();
              }}
              aria-label="Minimize Portal"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#475569] hover:bg-white/75"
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
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#475569] hover:bg-white/75"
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
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#dc2626] hover:bg-rose-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
