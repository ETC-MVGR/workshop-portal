import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Lock, Unlock, Delete, Sparkles, AlertTriangle, ShieldAlert } from "lucide-react";

interface LockScreenProps {
  workshopTitle: string;
  workshopStatus: "OPEN" | "LOCKED";
  connected: boolean;
  phase: "IDLE" | "VERIFYING" | "DECRYPTING";
  progressPercent: number;
  progressStage: string;
  errorMsg: string | null;
  lockNotice: string | null;
  onSubmitPin: (pin: string) => void;
}

export function LockScreen({
  workshopTitle,
  workshopStatus,
  connected,
  phase,
  progressPercent,
  progressStage,
  errorMsg,
  lockNotice,
  onSubmitPin,
}: LockScreenProps) {
  const [pin, setPin] = useState("");
  const isBusy = phase !== "IDLE";
  const isLockedByAdmin = workshopStatus === "LOCKED";

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isBusy || isLockedByAdmin) return;
      if (/^\d$/.test(e.key) && pin.length < 6) {
        setPin((prev) => prev + e.key);
      } else if (e.key === "Backspace") {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === "Enter" && pin.length === 6) {
        onSubmitPin(pin);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pin, isBusy, isLockedByAdmin, onSubmitPin]);

  const appendDigit = (digit: string) => {
    if (isBusy || isLockedByAdmin || pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 6) {
      onSubmitPin(next);
    }
  };

  const backspace = () => {
    if (isBusy) return;
    setPin((prev) => prev.slice(0, -1));
  };

  const clearPin = () => {
    if (isBusy) return;
    setPin("");
  };

  // Ring geometry for Soft UI 3D decryption progress
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (progressPercent / 100) * circumference;

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden p-6">
      {/* Ambient Soft 3D Floating Orbs */}
      <motion.div
        animate={{ y: [0, -14, 0], x: [0, 8, 0] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-24 left-16 h-72 w-72 rounded-full bg-indigo-300/25 blur-3xl"
      />
      <motion.div
        animate={{ y: [0, 16, 0], x: [0, -10, 0] }}
        transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -bottom-24 right-16 h-80 w-80 rounded-full bg-sky-300/25 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="sft-card-3d relative z-10 flex w-full max-w-[440px] flex-col items-center rounded-[32px] p-8"
      >
        {/* Top Notice Banner (Remote Kill-Switch / Lock Notice) */}
        <AnimatePresence>
          {lockNotice && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="sft-well-3d mb-5 flex w-full items-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs font-semibold text-rose-700"
            >
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{lockNotice}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Soft 3D Icon / Progress Ring */}
        <div className="relative mb-5 flex h-32 w-32 items-center justify-center">
          <div className="sft-well-3d absolute inset-0 rounded-full" />
          {phase === "DECRYPTING" ? (
            <>
              <svg className="relative z-10 h-32 w-32 -rotate-90" viewBox="0 0 132 132">
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.25)"
                  strokeWidth="10"
                />
                <motion.circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="url(#sftGrad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  animate={{ strokeDashoffset: strokeOffset }}
                  transition={{ duration: 0.2 }}
                />
                <defs>
                  <linearGradient id="sftGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#06b6d4" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold text-indigo-700">
                  {progressPercent}%
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Decrypt
                </span>
              </div>
            </>
          ) : (
            <motion.div
              animate={
                phase === "VERIFYING"
                  ? { scale: [1, 1.06, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 1.1, repeat: phase === "VERIFYING" ? Infinity : 0 }}
              className="sft-pill-3d relative z-10 flex h-20 w-20 items-center justify-center rounded-3xl"
            >
              {isLockedByAdmin ? (
                <Lock className="h-9 w-9 text-rose-500" />
              ) : (
                <Unlock className="h-9 w-9 text-indigo-600" />
              )}
            </motion.div>
          )}
        </div>

        <h1 className="text-center text-xl font-extrabold tracking-tight text-slate-800">
          {workshopTitle}
        </h1>
        <p className="mt-1 text-center text-xs font-medium text-slate-500">
          {phase === "DECRYPTING"
            ? progressStage
            : phase === "VERIFYING"
            ? "Verifying session PIN with instructor..."
            : isLockedByAdmin
            ? "Exam Mode Active — Workspace is locked by instructor"
            : "Enter the 6-digit workshop PIN to launch Antigravity"}
        </p>

        {/* 6 Recessed 3D PIN Digit Wells */}
        <motion.div
          animate={errorMsg ? { x: [0, -8, 8, -6, 6, 0] } : {}}
          transition={{ duration: 0.35 }}
          className="mt-6 flex items-center gap-2.5"
        >
          {Array.from({ length: 6 }).map((_, idx) => {
            const char = pin[idx];
            const isActive = idx === pin.length && !isBusy && !isLockedByAdmin;
            return (
              <div
                key={idx}
                className={`sft-well-3d flex h-12 w-11 items-center justify-center rounded-2xl text-lg font-extrabold transition-all ${
                  isActive ? "ring-2 ring-indigo-400/70" : ""
                }`}
              >
                <AnimatePresence mode="popLayout">
                  {char ? (
                    <motion.span
                      key={`${idx}-${char}`}
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 450, damping: 24 }}
                      className="text-indigo-700"
                    >
                      {char}
                    </motion.span>
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-400/40" />
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </motion.div>

        {errorMsg && (
          <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-rose-600">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Tactile 3D Keypad */}
        <div className="mt-6 grid w-full max-w-[290px] grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              disabled={isBusy || isLockedByAdmin}
              onClick={() => appendDigit(d)}
              className="sft-btn-3d h-12 rounded-2xl text-base font-bold text-slate-700 disabled:opacity-45"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            disabled={isBusy || isLockedByAdmin || pin.length === 0}
            onClick={clearPin}
            className="sft-btn-3d h-12 rounded-2xl text-xs font-bold text-slate-500 disabled:opacity-45"
          >
            CLEAR
          </button>
          <button
            type="button"
            disabled={isBusy || isLockedByAdmin}
            onClick={() => appendDigit("0")}
            className="sft-btn-3d h-12 rounded-2xl text-base font-bold text-slate-700 disabled:opacity-45"
          >
            0
          </button>
          <button
            type="button"
            disabled={isBusy || isLockedByAdmin || pin.length === 0}
            onClick={backspace}
            aria-label="Backspace"
            className="sft-btn-3d flex h-12 items-center justify-center rounded-2xl text-slate-600 disabled:opacity-45"
          >
            <Delete className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={isBusy || isLockedByAdmin || pin.length !== 6 || !connected}
          onClick={() => onSubmitPin(pin)}
          className="sft-btn-primary-3d mt-5 flex h-12 w-full max-w-[290px] items-center justify-center gap-2 rounded-2xl text-sm font-bold disabled:opacity-45"
        >
          <Sparkles className="h-4 w-4" />
          <span>
            {phase === "DECRYPTING"
              ? "Decrypting Runtime..."
              : phase === "VERIFYING"
              ? "Validating PIN..."
              : "Unlock Ephemeral Workspace"}
          </span>
        </button>

        <p className="mt-4 text-[11px] font-medium text-slate-400">
          Zero-trace ephemeral sandbox · Auto-wipes on lock or exit
        </p>
      </motion.div>
    </div>
  );
}
