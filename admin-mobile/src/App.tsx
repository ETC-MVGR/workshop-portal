import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { motion } from "motion/react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Unlock,
} from "lucide-react";
import {
  ADMIN_EMAIL,
  auth,
  generateSixDigitPin,
  signInAdmin,
  signOutAdmin,
  subscribeAdminState,
  syncWorkshopState,
  type AdminWorkshopData,
} from "./lib/firebase";

function isValidDecryptionKey(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return true;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) || trimmed.length % 4 !== 0) {
    return false;
  }
  try {
    return atob(trimmed).length === 32;
  } catch {
    return false;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState<AdminWorkshopData>({
    status: "LOCKED",
    workshopTitle: "University Lab Workshop",
    activePin: "------",
    decryptionKey: "",
    keyV1: "",
    pinVersion: 0,
    autoRotateMinutes: 0,
  });
  const [keyInput, setKeyInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [inputsInitialized, setInputsInitialized] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  const isAuthorizedAdmin =
    Boolean(user) &&
    (!ADMIN_EMAIL ||
      user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase());

  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    return subscribeAdminState(
      (remote) => {
        setData(remote);
        if (!inputsInitialized) {
          if (remote.decryptionKey) setKeyInput(remote.decryptionKey);
          if (remote.workshopTitle) setTitleInput(remote.workshopTitle);
          setInputsInitialized(true);
        }
      },
      (err) => setError(err.message)
    );
  }, [isAuthorizedAdmin, inputsInitialized]);

  // Optional auto-rotate PIN interval when workshop is OPEN
  useEffect(() => {
    if (!isAuthorizedAdmin || data.status !== "OPEN" || data.autoRotateMinutes === 0) {
      return;
    }
    const ms = data.autoRotateMinutes * 60 * 1000;
    const id = setInterval(() => {
      void syncWorkshopState({
        ...data,
        activePin: generateSixDigitPin(),
        pinVersion: Date.now(),
      });
    }, ms);
    return () => clearInterval(id);
  }, [isAuthorizedAdmin, data]);

  const applyUpdate = async (patch: Partial<AdminWorkshopData>, noticeMsg?: string) => {
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const next = { ...data, ...patch };
      if (!/^\d{6}$/.test(next.activePin)) {
        next.activePin = generateSixDigitPin();
      }
      if (next.status === "OPEN" && !next.decryptionKey.trim()) {
        throw new Error(
          "Decryption Key Vault is empty — paste and save your 64-char Hex key below before opening."
        );
      }
      await syncWorkshopState(next);
      if (noticeMsg) setSavedNotice(noticeMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="sft-card-3d rounded-3xl px-8 py-6 text-sm font-bold text-slate-600">
          Connecting to WorkshopPortal...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-5">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="sft-card-3d flex w-full max-w-sm flex-col items-center rounded-[32px] p-8 text-center"
        >
          <div className="sft-well-3d mb-5 flex h-20 w-20 items-center justify-center rounded-3xl">
            <ShieldCheck className="h-10 w-10 text-indigo-600" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-800">
            WorkshopPortal Admin
          </h1>
          <p className="mt-1.5 text-xs font-medium text-slate-500">
            Sign in with your instructor Google account to control lab machines.
          </p>
          <button
            type="button"
            onClick={() => void signInAdmin()}
            className="sft-btn-3d mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-indigo-700"
          >
            Sign in with Google
          </button>
        </motion.div>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-5">
        <div className="sft-card-3d flex w-full max-w-sm flex-col items-center rounded-[32px] p-8 text-center">
          <ShieldAlert className="mb-3 h-10 w-10 text-rose-500" />
          <h2 className="text-lg font-extrabold text-slate-800">Access Denied</h2>
          <p className="mt-1 text-xs text-slate-500">
            Signed in as {user.email}. Only the configured instructor account can
            control this workshop.
          </p>
          <button
            type="button"
            onClick={() => void signOutAdmin()}
            className="sft-btn-3d mt-5 rounded-2xl px-5 py-2.5 text-xs font-bold text-slate-700"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const isOpen = data.status === "OPEN";
  const vaultArmed = Boolean(data.decryptionKey.trim());

  const handleCopyPin = () => {
    if (!/^\d{6}$/.test(data.activePin)) return;
    void navigator.clipboard.writeText(data.activePin);
    setCopiedPin(true);
    setTimeout(() => setCopiedPin(false), 1500);
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col justify-center gap-5 px-4 py-6 sm:px-6">
      {/* Compact Top Bar */}
      <header className="sft-card-3d flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="sft-well-3d flex h-10 w-10 items-center justify-center rounded-2xl text-[#3b4fe4]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold tracking-tight text-[#0f172a]">
                WorkshopPortal Admin
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  vaultArmed
                    ? "bg-[#ecfdf5] text-[#065f46] ring-1 ring-[#059669]/20"
                    : "bg-[#fef2f2] text-[#991b1b] ring-1 ring-[#dc2626]/20"
                }`}
              >
                {vaultArmed ? "Vault Armed" : "Vault Empty"}
              </span>
            </div>
            <div className="text-[11px] font-medium text-[#64748b]">
              {data.workshopTitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden rounded-full bg-white/60 px-3 py-1.5 text-[11px] font-semibold text-slate-600 sm:inline">
            {user.email}
          </span>
          <button
            type="button"
            onClick={() => void signOutAdmin()}
            aria-label="Sign out"
            className="sft-btn-3d flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-slate-600"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      {/* Status Alerts */}
      {error && (
        <div className="sft-well-3d rounded-2xl px-4 py-2.5 text-center text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="sft-well-3d rounded-2xl px-4 py-2.5 text-center text-xs font-semibold text-emerald-700">
          {savedNotice}
        </div>
      )}

      {/* Main 2-Column Command Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        {/* Left: Active PIN Deck */}
        <section className="sft-card-3d flex flex-col justify-between rounded-[30px] p-6 md:col-span-7">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">
              Active Workshop PIN
            </span>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-600">
              Auto-Rotate: {data.autoRotateMinutes === 0 ? "Manual" : `${data.autoRotateMinutes}m`}
            </span>
          </div>

          <div className="sft-well-3d relative my-5 flex items-center justify-center rounded-2xl py-6">
            <span className="font-mono text-4xl font-black tracking-[0.28em] text-[#0f172a] sm:text-5xl">
              {data.activePin}
            </span>
            <button
              type="button"
              onClick={handleCopyPin}
              aria-label="Copy PIN"
              title="Copy PIN"
              className="sft-btn-3d absolute right-3 flex h-9 w-9 items-center justify-center rounded-xl text-slate-600"
            >
              {copiedPin ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void applyUpdate({
                  activePin: generateSixDigitPin(),
                  pinVersion: Date.now(),
                })
              }
              className="sft-btn-3d flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold text-slate-700"
            >
              <RefreshCw className="h-4 w-4 text-indigo-600" />
              <span>Rotate PIN Now</span>
            </button>

            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 shrink-0 text-slate-400" />
              {([0, 15, 30] as const).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => void applyUpdate({ autoRotateMinutes: mins })}
                  className={`sft-btn-3d flex-1 rounded-xl py-2 text-xs font-bold ${
                    data.autoRotateMinutes === mins
                      ? "text-indigo-700 ring-2 ring-indigo-400/70"
                      : "text-slate-500"
                  }`}
                >
                  {mins === 0 ? "Manual" : `${mins}m`}
                </button>
              ))}
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              Keep this tab open and awake while auto-rotation is enabled.
            </p>
          </div>
        </section>

        {/* Right: Master Lab Control Kill-Switch */}
        <motion.section
          layout
          className="sft-card-3d flex flex-col justify-between rounded-[30px] p-6 md:col-span-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">
              Master Lab Control
            </span>
            <span
              className={`flex items-center gap-1.5 text-[11px] font-bold ${
                isOpen ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isOpen ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              {isOpen ? "OPEN" : "LOCKED"}
            </span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            disabled={saving}
            onClick={() => {
              const effectiveKey = data.decryptionKey.trim() || keyInput.trim();
              if (!isOpen && !isValidDecryptionKey(effectiveKey)) {
                setError(
                  "Invalid key format: must be 64-character Hex (or 32-byte Base64) from packer-cli"
                );
                return;
              }
              void applyUpdate(
                {
                  status: isOpen ? "LOCKED" : "OPEN",
                  decryptionKey: effectiveKey,
                  pinVersion: Date.now(),
                },
                isOpen
                  ? "Exam Mode enabled — all lab PCs locked."
                  : "Workshop OPEN — PIN active."
              );
            }}
            className={`mt-5 flex min-h-40 w-full flex-1 flex-col items-center justify-center rounded-3xl border px-4 py-6 text-center transition-all ${
              isOpen
                ? "border-emerald-300/50 bg-gradient-to-br from-[#059669] to-[#047857] text-white shadow-[0_14px_30px_rgba(5,150,105,0.34)]"
                : "border-red-300/50 bg-gradient-to-br from-[#dc2626] to-[#b91c1c] text-white shadow-[0_14px_30px_rgba(220,38,38,0.34)]"
            }`}
          >
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
              {isOpen ? (
                <Unlock className="h-7 w-7" />
              ) : (
                <Lock className="h-7 w-7" />
              )}
            </div>
            <div className="text-lg font-black tracking-wide">
              {isOpen ? "WORKSHOP OPEN" : "EXAM MODE"}
            </div>
            <span className="mt-1.5 text-[11px] font-semibold opacity-90">
              {isOpen
                ? "Tap to lock & wipe all lab PCs"
                : "Tap to unlock & allow PIN access"}
            </span>
          </motion.button>
        </motion.section>
      </div>

      {/* Bottom Row: Decryption Key Vault & Workshop Title */}
      <section className="sft-card-3d flex flex-col gap-3 rounded-[30px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-slate-500">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            <span>Decryption Key Vault &amp; Workshop Title</span>
          </div>

          <div className="flex items-center gap-2">
            {data.keyV1 ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setKeyInput(data.keyV1);
                  void applyUpdate(
                    { decryptionKey: data.keyV1 },
                    "Restored backup key v1 to vault."
                  );
                }}
                className="sft-btn-3d rounded-xl px-3 py-1.5 text-[11px] font-bold text-emerald-700"
              >
                Restore v1
              </button>
            ) : null}
            <button
              type="button"
              disabled={saving || !keyInput.trim()}
              onClick={() => {
                const trimmed = keyInput.trim();
                if (!trimmed || !isValidDecryptionKey(trimmed)) {
                  setError(
                    "Enter a valid 64-character Hex (or 32-byte Base64) key before saving v1."
                  );
                  return;
                }
                void applyUpdate(
                  { keyV1: trimmed, decryptionKey: trimmed },
                  "Saved key as protected backup v1."
                );
              }}
              className="sft-btn-3d rounded-xl px-3 py-1.5 text-[11px] font-bold text-indigo-700 disabled:opacity-45"
            >
              {data.keyV1 ? "Update v1" : "Save as v1"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="sft-well-3d flex items-center rounded-2xl px-3 md:col-span-5">
            <input
              type={showKey ? "text" : "password"}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Paste 64-char Hex AES-256 key"
              className="h-11 w-full bg-transparent font-mono text-xs text-slate-700 outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              aria-label="Toggle key visibility"
              className="p-1.5 text-slate-500"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Workshop Title"
            className="sft-well-3d h-11 w-full rounded-2xl px-3.5 text-xs font-semibold text-slate-700 outline-none md:col-span-4"
          />

          <button
            type="button"
            disabled={saving}
            onClick={() => {
              const trimmedKey = keyInput.trim();
              if (!isValidDecryptionKey(trimmedKey)) {
                setError(
                  "Invalid key format: must be 64-character Hex (or 32-byte Base64) from packer-cli"
                );
                return;
              }
              void applyUpdate(
                {
                  decryptionKey: trimmedKey,
                  keyV1: data.keyV1 || trimmedKey,
                  workshopTitle: titleInput.trim() || "University Lab Workshop",
                },
                "Vault & workshop title saved to Firebase."
              );
            }}
            className="sft-btn-3d h-11 w-full rounded-2xl text-xs font-bold text-indigo-700 md:col-span-3"
          >
            Save Settings
          </button>
        </div>
      </section>
    </div>
  );
}
