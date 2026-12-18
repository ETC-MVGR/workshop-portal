import { useEffect, useRef, useState } from "react";

const DOWNLOADS = {
  windows: {
    label: "Windows",
    url: "https://github.com/ETC-MVGR/workshop-portal/releases/download/v0.1.0/WorkshopPortal-Setup.exe",
    filename: "WorkshopPortal-Setup.exe",
    meta: "Windows 10 / 11 (x64) · 234.4 MB · Desktop shortcut included",
    step1: "Run WorkshopPortal-Setup.exe.",
  },
  appimage: {
    label: "Linux (.AppImage)",
    url: "https://github.com/ETC-MVGR/workshop-portal/releases/download/v0.1.0/WorkshopPortal.AppImage",
    filename: "WorkshopPortal.AppImage",
    meta: "Linux x64 (.AppImage) · 307.5 MB · Portable executable",
    step1: "chmod +x WorkshopPortal.AppImage and run it.",
  },
  deb: {
    label: "Linux (.deb)",
    url: "https://github.com/ETC-MVGR/workshop-portal/releases/download/v0.1.0/WorkshopPortal.deb",
    filename: "WorkshopPortal.deb",
    meta: "Ubuntu / Debian (amd64) · 232.6 MB · System package",
    step1: "Install with sudo apt install ./WorkshopPortal.deb.",
  },
} as const;

type TargetOs = keyof typeof DOWNLOADS;

interface ConfettiPiece {
  id: number;
  left: number;
  size: number;
  round: boolean;
  color: string;
  delay: string;
  duration: string;
}

export default function App() {
  const [phase, setPhase] = useState<"idle" | "loading" | "done">("idle");
  const [targetOs, setTargetOs] = useState<TargetOs>(() =>
    /Linux|X11/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent)
      ? "appimage"
      : "windows"
  );
  const [progress, setProgress] = useState(0);
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);
  const [showHelp, setShowHelp] = useState(false);
  const [previewMode, setPreviewMode] = useState<"download" | "pin">("download");
  const [orbPop, setOrbPop] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const currentTarget = DOWNLOADS[targetOs];

  const triggerRealDownload = () => {
    const a = document.createElement("a");
    a.href = currentTarget.url;
    a.download = currentTarget.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const spawnConfetti = () => {
    const cols = ["#FFA58B", "#9FE8C8", "#FFE08A", "#B8A4FF", "#FFB3D9", "#9CC9FF"];
    const pieces: ConfettiPiece[] = Array.from({ length: 22 }, (_, i) => ({
      id: Date.now() + i,
      left: Math.round(Math.random() * 96),
      size: 10 + Math.round(Math.random() * 14),
      round: Math.random() > 0.45,
      color: cols[i % 6],
      delay: (Math.random() * 0.7).toFixed(2) + "s",
      duration: (2.4 + Math.random() * 1.4).toFixed(2) + "s",
    }));
    setConfetti(pieces);
  };

  const handleStartDownload = () => {
    if (phase !== "idle") return;
    setPhase("loading");
    setProgress(0);
    triggerRealDownload();

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let p = 0;
    timerRef.current = window.setInterval(() => {
      p += reduce ? 100 : 5 + Math.random() * 4;
      if (p >= 100) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        setProgress(100);
        window.setTimeout(
          () => {
            setPhase("done");
            spawnConfetti();
          },
          reduce ? 0 : 350
        );
      } else {
        setProgress(Math.round(p));
      }
    }, 60);
  };

  const handleResetAndRetry = () => {
    setPhase("idle");
    setProgress(0);
    setConfetti([]);
    triggerRealDownload();
  };

  const handleMockupMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ x: Number((-ny * 8).toFixed(2)), y: Number((nx * 10).toFixed(2)) });
  };

  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "#F1ECFF",
        color: "#3A2A66",
      }}
    >
      {/* Background Soft Blobs */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          width: 440,
          height: 440,
          borderRadius: "50%",
          left: -170,
          top: -160,
          background: "#E6DDFF",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          width: 340,
          height: 340,
          borderRadius: "50%",
          right: -120,
          bottom: -100,
          background: "#FFE6DC",
        }}
      />

      {/* Confetti Layer */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          pointerEvents: "none",
          zIndex: 5,
        }}
      >
        {confetti.map((c) => (
          <div
            key={c.id}
            className="cf"
            style={{
              position: "absolute",
              top: -40,
              left: `${c.left}%`,
              width: c.size,
              height: c.size,
              borderRadius: c.round ? "50%" : "30%",
              background: c.color,
              animationDelay: c.delay,
              animationDuration: c.duration,
              boxShadow:
                "inset -3px -4px 6px rgba(0,0,0,.15), inset 3px 3px 6px rgba(255,255,255,.6)",
            }}
          />
        ))}
      </div>

      {/* Compact Header */}
      <header
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "20px clamp(20px,5vw,48px) 0",
          maxWidth: 1100,
          width: "100%",
          margin: "0 auto",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            aria-hidden="true"
            style={{
              width: 40,
              height: 40,
              borderRadius: 14,
              background:
                "radial-gradient(circle at 30% 26%, rgba(255,255,255,.75) 0, rgba(255,255,255,0) 36%), #FFA58B",
              boxShadow:
                "inset -5px -5px 10px rgba(120,60,40,.25), inset 4px 4px 8px rgba(255,255,255,.6), 6px 9px 16px rgba(90,60,170,.22)",
            }}
          />
          <span
            className="font-display"
            style={{ fontWeight: 700, fontSize: 23, letterSpacing: "-.01em" }}
          >
            WorkshopPortal
          </span>
        </div>

        <button
          type="button"
          className="clay-pill"
          onClick={() => setShowHelp((v) => !v)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            minHeight: 40,
            padding: "0 20px",
            border: 0,
            borderRadius: 999,
            background: "#FBF9FF",
            color: "#3A2A66",
            fontFamily: "'Nunito',sans-serif",
            fontWeight: 700,
            fontSize: 14,
            boxShadow:
              "inset -3px -3px 6px rgba(120,90,200,.14), inset 3px 3px 6px rgba(255,255,255,.9), 5px 7px 14px rgba(90,60,170,.16)",
          }}
        >
          {showHelp ? "Close help" : "Need help?"}
        </button>
      </header>

      {/* Interactive Help Drawer */}
      {showHelp && (
        <div
          className="pop"
          style={{
            position: "relative",
            zIndex: 3,
            maxWidth: 1100,
            width: "calc(100% - 40px)",
            margin: "16px auto 0",
            padding: "16px 22px",
            borderRadius: 24,
            background: "#FBF9FF",
            fontSize: 14,
            lineHeight: 1.5,
            color: "#5B4C8A",
            boxShadow:
              "inset -4px -4px 8px rgba(120,90,200,.12), inset 4px 4px 8px rgba(255,255,255,.9), 8px 12px 24px rgba(90,60,170,.15)",
          }}
        >
          <strong style={{ color: "#3A2A66" }}>Quick Help:</strong> Download and
          run <code>WorkshopPortal-Setup.exe</code>, open{" "}
          <strong>WorkshopPortal</strong> from your Desktop, enter the 6-digit
          session PIN from your instructor, then double-click{" "}
          <strong>Antigravity</strong> on the workspace desktop.
        </div>
      )}

      {/* Main Content */}
      <main
        style={{
          position: "relative",
          zIndex: 2,
          flex: 1,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 36,
          padding: "24px clamp(20px,5vw,48px) 48px",
          maxWidth: 1100,
          width: "100%",
          margin: "0 auto",
        }}
      >
        {/* Left Column */}
        <div style={{ flex: "1 1 420px", minWidth: 0 }}>
          {phase !== "done" ? (
            <div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minHeight: 34,
                  padding: "0 16px",
                  borderRadius: 999,
                  background: "#FBF9FF",
                  fontWeight: 700,
                  fontSize: 13,
                  boxShadow:
                    "inset -3px -3px 6px rgba(120,90,200,.14), inset 3px 3px 6px rgba(255,255,255,.9), 4px 6px 12px rgba(90,60,170,.14)",
                }}
              >
                AGY Environment &middot; Ephemeral Lab Build
              </div>

              <h1
                className="font-display"
                style={{
                  margin: "16px 0 14px",
                  fontWeight: 700,
                  fontSize: "clamp(32px,4.4vw,52px)",
                  lineHeight: 1.05,
                  letterSpacing: "-.02em",
                }}
              >
                Launch Antigravity. Leave zero trace.
              </h1>

              <p
                style={{
                  margin: "0 0 26px",
                  maxWidth: 440,
                  fontSize: 17,
                  lineHeight: 1.55,
                  color: "#5B4C8A",
                }}
              >
                Run an isolated Antigravity IDE workspace with your 6-digit
                session PIN&mdash;no permanent install, no leftover settings or
                files on lab machines.
              </p>

              <button
                type="button"
                onClick={handleStartDownload}
                className="clay-btn font-display"
                style={{
                  position: "relative",
                  overflow: "hidden",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                  minWidth: "min(280px,100%)",
                  border: 0,
                  borderRadius: 999,
                  padding: "17px 32px",
                  fontSize: 19,
                  fontWeight: 600,
                  color: "#3A2A66",
                  background: "#FFA58B",
                  boxShadow:
                    "inset -6px -7px 14px rgba(130,70,40,.28), inset 6px 7px 12px rgba(255,255,255,.65), 10px 14px 26px rgba(120,80,200,.3)",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${phase === "idle" ? 0 : progress}%`,
                    background: "rgba(255,255,255,.5)",
                    transition: "width .22s cubic-bezier(.22,1,.36,1)",
                  }}
                />
                <svg
                  aria-hidden="true"
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#3A2A66"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ position: "relative" }}
                >
                  <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />
                </svg>
                <span style={{ position: "relative" }}>
                  {phase === "loading"
                    ? progress >= 100
                      ? "All done!"
                      : `Downloading ${progress}%`
                    : `Download for ${currentTarget.label}`}
                </span>
              </button>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 22,
                }}
              >
                <span style={{ fontSize: 14, fontWeight: 700, color: "#5B4C8A" }}>
                  Also for
                </span>
                {(["windows", "appimage", "deb"] as TargetOs[])
                  .filter((k) => k !== targetOs)
                  .map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        if (phase === "idle") setTargetOs(k);
                      }}
                      className="clay-pill"
                      style={{
                        minHeight: 38,
                        padding: "0 18px",
                        border: 0,
                        borderRadius: 999,
                        background: "#FBF9FF",
                        color: "#3A2A66",
                        fontFamily: "'Nunito',sans-serif",
                        fontWeight: 700,
                        fontSize: 14,
                        boxShadow:
                          "inset -3px -3px 6px rgba(120,90,200,.14), inset 3px 3px 6px rgba(255,255,255,.9), 5px 7px 14px rgba(90,60,170,.16)",
                      }}
                    >
                      {DOWNLOADS[k].label}
                    </button>
                  ))}
              </div>

              <p style={{ margin: "16px 0 0", fontSize: 13, color: "#5B4C8A" }}>
                {currentTarget.meta}
              </p>
            </div>
          ) : (
            <div className="pop">
              <h1
                className="font-display"
                style={{
                  margin: "0 0 14px",
                  fontWeight: 700,
                  fontSize: "clamp(32px,4.4vw,52px)",
                  lineHeight: 1.05,
                  letterSpacing: "-.02em",
                }}
              >
                You&apos;re in. Thank you!
              </h1>
              <p
                style={{
                  margin: "0 0 22px",
                  maxWidth: 460,
                  fontSize: 17,
                  lineHeight: 1.55,
                  color: "#5B4C8A",
                }}
              >
                Your Windows installer download has started. Follow these 3 quick
                steps:
              </p>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 14,
                  marginBottom: 24,
                }}
              >
                {[
                  {
                    n: "1",
                    bg: "#9FE8C8",
                    sh: "rgba(0,80,50,.22)",
                    t: "Open the setup",
                    d: currentTarget.step1,
                  },
                  {
                    n: "2",
                    bg: "#FFE08A",
                    sh: "rgba(120,90,0,.22)",
                    t: "Enter your PIN",
                    d: "Type the 6-digit workshop code.",
                  },
                  {
                    n: "3",
                    bg: "#FFB3D9",
                    sh: "rgba(130,30,80,.22)",
                    t: "Open Antigravity",
                    d: "Double-click on the desktop.",
                  },
                ].map((s) => (
                  <div
                    key={s.n}
                    style={{
                      flex: "1 1 130px",
                      padding: 18,
                      borderRadius: 26,
                      background: "#FBF9FF",
                      boxShadow:
                        "inset -5px -5px 10px rgba(120,90,200,.14), inset 5px 5px 10px rgba(255,255,255,.9), 8px 12px 22px rgba(90,60,170,.16)",
                    }}
                  >
                    <div
                      className="font-display"
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 10,
                        fontWeight: 700,
                        fontSize: 17,
                        background: s.bg,
                        boxShadow: `inset -3px -4px 7px ${s.sh}, inset 3px 3px 6px rgba(255,255,255,.7)`,
                      }}
                    >
                      {s.n}
                    </div>
                    <div
                      className="font-display"
                      style={{ fontWeight: 600, fontSize: 17, marginBottom: 3 }}
                    >
                      {s.t}
                    </div>
                    <div
                      style={{ fontSize: 13.5, lineHeight: 1.4, color: "#5B4C8A" }}
                    >
                      {s.d}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleResetAndRetry}
                className="clay-pill"
                style={{
                  minHeight: 42,
                  padding: "0 22px",
                  border: 0,
                  borderRadius: 999,
                  background: "#FBF9FF",
                  color: "#3A2A66",
                  fontFamily: "'Nunito',sans-serif",
                  fontWeight: 700,
                  fontSize: 14,
                  boxShadow:
                    "inset -3px -3px 6px rgba(120,90,200,.14), inset 3px 3px 6px rgba(255,255,255,.9), 5px 7px 14px rgba(90,60,170,.16)",
                }}
              >
                Didn&apos;t start? Download again
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Compact Interactive 3D Clay Mockup */}
        <div
          style={{
            flex: "1 1 320px",
            minWidth: 0,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            onPointerMove={handleMockupMove}
            onPointerLeave={() => setTilt({ x: 0, y: 0 })}
            style={{
              position: "relative",
              width: "100%",
              maxWidth: 360,
              height: 375,
              perspective: 900,
            }}
          >
            {/* Interactive Clay Card */}
            <div
              style={{
                position: "absolute",
                left: 24,
                right: 24,
                top: 38,
                bottom: 16,
                borderRadius: 42,
                padding: 24,
                background: "#FBF9FF",
                transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                transition: "transform 180ms cubic-bezier(.23,1,.32,1)",
                boxShadow:
                  "inset -8px -8px 16px rgba(120,90,200,.16), inset 8px 8px 16px rgba(255,255,255,.95), 14px 20px 38px rgba(90,60,170,.24)",
              }}
            >
              {/* Window Dots */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
                <div style={{ display: "flex", gap: 8 }}>
                  <div style={{ width: 14, height: 14, borderRadius: "50%", background: "#FFA58B", boxShadow: "inset -2px -2px 4px rgba(0,0,0,.18), inset 2px 2px 3px rgba(255,255,255,.6)" }} />
                  <div style={{ width: 14, height: 14, borderRadius: "50%", background: "#FFE08A", boxShadow: "inset -2px -2px 4px rgba(0,0,0,.18), inset 2px 2px 3px rgba(255,255,255,.6)" }} />
                  <div style={{ width: 14, height: 14, borderRadius: "50%", background: "#9FE8C8", boxShadow: "inset -2px -2px 4px rgba(0,0,0,.18), inset 2px 2px 3px rgba(255,255,255,.6)" }} />
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#7C6BA8" }}>
                  {previewMode === "download" ? "Installer" : "PIN Screen"}
                </span>
              </div>

              {/* Interactive Center Orb (triggers download) */}
              <button
                type="button"
                onClick={handleStartDownload}
                title="Download WorkshopPortal"
                className="clay-btn"
                style={{
                  width: 96,
                  height: 96,
                  margin: "0 auto 20px",
                  borderRadius: "50%",
                  border: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background:
                    previewMode === "download"
                      ? "radial-gradient(circle at 30% 26%, rgba(255,255,255,.75) 0, rgba(255,255,255,0) 38%), #FFA58B"
                      : "radial-gradient(circle at 30% 26%, rgba(255,255,255,.75) 0, rgba(255,255,255,0) 38%), #B8A4FF",
                  boxShadow:
                    "inset -10px -12px 20px rgba(130,70,40,.25), inset 6px 6px 12px rgba(255,255,255,.55), 10px 14px 24px rgba(90,60,170,.26)",
                }}
              >
                {previewMode === "download" ? (
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#3A2A66" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />
                  </svg>
                ) : (
                  <span className="font-display" style={{ fontSize: 18, fontWeight: 700, color: "#3A2A66" }}>
                    PIN
                  </span>
                )}
              </button>

              {/* Dynamic Inner Preview: Download Bars OR 6-Digit PIN Dots */}
              {previewMode === "download" ? (
                <>
                  <div style={{ height: 16, width: "78%", margin: "0 auto 10px", borderRadius: 999, background: "#E9E2FF", boxShadow: "inset 2px 3px 5px rgba(120,90,200,.24), inset -2px -2px 5px rgba(255,255,255,.9)" }} />
                  <div style={{ height: 16, width: "54%", margin: "0 auto 22px", borderRadius: 999, background: "#E9E2FF", boxShadow: "inset 2px 3px 5px rgba(120,90,200,.24), inset -2px -2px 5px rgba(255,255,255,.9)" }} />
                </>
              ) : (
                <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 24 }}>
                  {[1, 2, 3, 4, 5, 6].map((d) => (
                    <div
                      key={d}
                      style={{
                        width: 24,
                        height: 30,
                        borderRadius: 10,
                        background: "#E9E2FF",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 14,
                        fontWeight: 800,
                        color: "#3A2A66",
                        boxShadow: "inset 2px 3px 5px rgba(120,90,200,.24), inset -2px -2px 4px rgba(255,255,255,.9)",
                      }}
                    >
                      &bull;
                    </div>
                  ))}
                </div>
              )}

              {/* Interactive Toggle Pill */}
              <button
                type="button"
                onClick={() =>
                  setPreviewMode((m) => (m === "download" ? "pin" : "download"))
                }
                title="Toggle preview mode"
                style={{
                  width: 80,
                  height: 38,
                  margin: "0 auto",
                  border: 0,
                  borderRadius: 999,
                  background: previewMode === "download" ? "#9FE8C8" : "#FFE08A",
                  padding: 4,
                  display: "flex",
                  cursor: "pointer",
                  justifyContent:
                    previewMode === "download" ? "flex-end" : "flex-start",
                  boxShadow:
                    "inset 3px 4px 7px rgba(0,80,50,.22), inset -2px -2px 5px rgba(255,255,255,.6)",
                  transition: "background 180ms ease",
                }}
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    background: "#FFFFFF",
                    boxShadow:
                      "2px 3px 6px rgba(0,60,40,.28), inset -2px -2px 4px rgba(120,90,200,.18)",
                  }}
                />
              </button>
            </div>

            {/* Interactive Floating Clay Orbs */}
            <button
              type="button"
              aria-label="Mint clay orb"
              onClick={() => setOrbPop((v) => !v)}
              className="fl"
              style={{
                position: "absolute",
                right: 0,
                top: 0,
                width: 76,
                height: 76,
                border: 0,
                cursor: "pointer",
                borderRadius: "50%",
                transform: orbPop ? "scale(1.06)" : "scale(1)",
                transition: "transform 300ms cubic-bezier(.22,1,.36,1)",
                background:
                  "radial-gradient(circle at 30% 26%, rgba(255,255,255,.75) 0, rgba(255,255,255,0) 38%), #9FE8C8",
                boxShadow:
                  "inset -8px -10px 16px rgba(0,80,50,.25), 10px 14px 22px rgba(90,60,170,.24)",
              }}
            />
            <div
              className="fl2"
              style={{
                position: "absolute",
                left: 0,
                bottom: 54,
                width: 68,
                height: 68,
                borderRadius: "50%",
                border: "18px solid #FFE08A",
                boxShadow:
                  "inset -4px -5px 8px rgba(120,90,0,.25), inset 4px 4px 8px rgba(255,255,255,.6), 8px 12px 18px rgba(90,60,170,.22)",
              }}
            />
            <div
              className="fl3"
              style={{
                position: "absolute",
                right: 18,
                bottom: 0,
                width: 48,
                height: 48,
                borderRadius: "50%",
                background:
                  "radial-gradient(circle at 30% 26%, rgba(255,255,255,.75) 0, rgba(255,255,255,0) 38%), #FFB3D9",
                boxShadow:
                  "inset -5px -6px 10px rgba(130,30,80,.25), 6px 10px 16px rgba(90,60,170,.24)",
              }}
            />
          </div>
        </div>
      </main>

      {/* Compact Footer */}
      <footer
        style={{
          position: "relative",
          zIndex: 2,
          padding: "0 clamp(20px,5vw,48px) 24px",
          textAlign: "center",
          fontSize: 14,
          color: "#5B4C8A",
        }}
      >
        WorkshopPortal &middot; Campus Lab Launcher
      </footer>
    </div>
  );
}
