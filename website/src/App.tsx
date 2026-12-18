import { useState } from "react";
import { motion } from "motion/react";
import {
  ShieldCheck,
  Lock,
  Download,
  Cpu,
  Trash2,
  Smartphone,
  Terminal,
  Sparkles,
} from "lucide-react";

export default function App() {
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const handleDownload = async (url: string, filename: string, label: string) => {
    setDownloadStatus(null);
    const trigger = () => {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setDownloadStatus(`Downloading ${filename}...`);
    };

    if (url.startsWith("http")) {
      trigger();
      return;
    }

    try {
      const res = await fetch(url, { method: "HEAD" });
      const type = res.headers.get("content-type") || "";
      if (!res.ok || type.includes("text/html")) {
        setDownloadStatus(
          `${label} binary not bundled at ${url} yet. Build with 'npm run tauri build' on that OS.`
        );
        return;
      }
      trigger();
    } catch {
      setDownloadStatus(`Unable to reach ${url}.`);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden pb-20">
      {/* Floating Soft 3D Navbar */}
      <nav className="mx-auto mt-5 flex max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="sft-card-3d flex w-full items-center justify-between rounded-3xl px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="sft-well-3d flex h-10 w-10 items-center justify-center rounded-2xl text-indigo-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight text-slate-800">
                WorkshopPortal
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Controlled Access & Ephemeral Lab Shell
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5 text-xs font-bold text-slate-600">
            <a href="#downloads" className="hover:text-indigo-600">
              Downloads
            </a>
            <a href="#architecture" className="hover:text-indigo-600">
              Architecture
            </a>
          </div>
        </div>
      </nav>

      {/* Hero + Download Lab Binaries */}
      <section
        id="downloads"
        className="mx-auto mt-10 grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12"
      >
        <div className="lg:col-span-6">
          <div className="sft-pill-3d inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Zero-Trace University Lab Wrapper</span>
          </div>

          <h1 className="mt-5 text-4xl font-black tracking-tight text-slate-800 sm:text-5xl">
            Controlled Access for{" "}
            <span className="bg-gradient-to-r from-indigo-600 to-sky-500 bg-clip-text text-transparent">
              Exam-Safe Labs
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed font-medium text-slate-600 sm:text-base">
            Keep official desktop tools encrypted inside{" "}
            <code className="rounded-lg bg-white/70 px-1.5 py-0.5 text-xs font-bold text-indigo-700">
              runtime.pak
            </code>
            . Unlock only during live workshops with the instructor&apos;s
            6-digit PIN—and wipe every trace across all lab PCs in one tap.
          </p>
        </div>

        {/* Right: Download Lab Binaries */}
        <div className="lg:col-span-6">
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="sft-card-3d flex flex-col gap-6 rounded-[34px] p-8"
          >
            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                <Terminal className="h-4 w-4" />
                <span>Cross-Platform Distribution</span>
              </div>
              <h2 className="mt-2 text-2xl font-black text-slate-800">
                Download Lab Binaries
              </h2>
              <p className="mt-2 text-xs leading-relaxed font-medium text-slate-500">
                Both installers bundle{" "}
                <code className="font-bold">runtime.pak</code>. Run{" "}
                <code className="font-bold">WorkshopPortal-Setup.exe</code> on
                Windows (creates Desktop &amp; Start Menu shortcuts) or{" "}
                <code className="font-bold">WorkshopPortal.AppImage</code> on
                Linux.
              </p>
              {downloadStatus && (
                <p className="mt-3 text-xs font-bold text-indigo-700">
                  {downloadStatus}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() =>
                  void handleDownload(
                    "https://github.com/ETC-MVGR/workshop-portal/releases/download/v0.1.0/WorkshopPortal-Setup.exe",
                    "WorkshopPortal-Setup.exe",
                    "Windows Installer (.exe)"
                  )
                }
                className="sft-btn-primary-3d flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-4 text-xs font-bold"
              >
                <Download className="h-4 w-4" />
                <span>Windows Installer (.exe)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleDownload(
                    "https://github.com/ETC-MVGR/workshop-portal/releases/download/v0.1.0/WorkshopPortal.AppImage",
                    "WorkshopPortal.AppImage",
                    "Linux (.AppImage)"
                  )
                }
                className="sft-btn-3d flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-4 text-xs font-bold text-slate-700"
              >
                <Download className="h-4 w-4 text-indigo-600" />
                <span>Linux (.AppImage)</span>
              </button>
            </div>
          </motion.section>
        </div>
      </section>

      {/* Architecture Cards */}
      <section id="architecture" className="mx-auto mt-20 max-w-6xl px-4 sm:px-6">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-black text-slate-800 sm:text-3xl">
            Zero-Trace Ephemeral Architecture
          </h2>
          <p className="mt-2 text-sm font-medium text-slate-500">
            Engineered so no binary, extension, or user setting ever persists on lab machines.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Lock,
              title: "AES-256-GCM Vault",
              desc: "packer-cli compresses with zstd and encrypts into 4 MiB authenticated chunks inside runtime.pak.",
            },
            {
              icon: Trash2,
              title: "Startup & Exit Hygiene",
              desc: "Automatically purges wp_ephemeral_session on boot, exit, crash recovery, or remote lock.",
            },
            {
              icon: Cpu,
              title: "Workspace Framing",
              desc: "Docks the native Antigravity window inside WorkshopPortal with a live session timer.",
            },
            {
              icon: Smartphone,
              title: "Mobile Kill-Switch",
              desc: "Toggle EXAM MODE from your phone to terminate process trees across all lab PCs instantly.",
            },
          ].map((item) => (
            <div key={item.title} className="sft-card-3d rounded-[28px] p-6">
              <div className="sft-well-3d mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-indigo-600">
                <item.icon className="h-6 w-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-800">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed font-medium text-slate-500">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
