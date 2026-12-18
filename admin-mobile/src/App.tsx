import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { motion } from "motion/react";
import {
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

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 p-4 pb-10">
      {/* Header */}
      <header className="sft-card-3d flex items-center justify-between rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="sft-well-3d flex h-9 w-9 items-center justify-center rounded-xl text-indigo-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-slate-800">
              Mobile Admin Lock
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              {user.email}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOutAdmin()}
          aria-label="Sign out"
          className="sft-btn-3d flex h-9 w-9 items-center justify-center rounded-xl text-slate-600"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </header>

      {error && (
        <div className="sft-well-3d rounded-2xl px-4 py-2.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="sft-well-3d rounded-2xl px-4 py-2.5 text-xs font-semibold text-emerald-700">
          {savedNotice}
        </div>
      )}

      {/* Master Toggle Card */}
      <motion.section
        layout
        className="sft-card-3d flex flex-col items-center rounded-[28px] p-5"
      >
        <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          Master Lab Control
        </span>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          disabled={saving}
          onClick={() => {
            const effectiveKey = data.decryptionKey.trim() || keyInput.trim();
            if (!isOpen && !isValidDecryptionKey(effectiveKey)) {
              setError("Invalid key format: must be 64-character Hex (or 32-byte Base64) from packer-cli");
              return;
            }
            void applyUpdate(
              {
                status: isOpen ? "LOCKED" : "OPEN",
                decryptionKey: effectiveKey,
                pinVersion: Date.now(),
              },
              isOpen ? "Exam Mode enabled — all lab PCs locked." : "Workshop OPEN — PIN active."
            );
          }}
          className={`mt-3 flex h-24 w-full flex-col items-center justify-center rounded-3xl border transition-all ${
            isOpen
              ? "border-emerald-300/60 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_12px_28px_rgba(16,185,129,0.38)]"
              : "border-rose-300/60 bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-[0_12px_28px_rgba(244,63,94,0.38)]"
          }`}
        >
          <div className="flex items-center gap-2 text-lg font-black tracking-wide">
            {isOpen ? (
              <>
                <Unlock className="h-6 w-6" />
                <span>WORKSHOP OPEN</span>
              </>
            ) : (
              <>
                <Lock className="h-6 w-6" />
                <span>EXAM MODE / LOCKED</span>
              </>
            )}
          </div>
          <span className="mt-1 text-[11px] font-semibold opacity-90">
            {isOpen
              ? "Tap to immediately lock & wipe all lab PCs"
              : "Tap to open workshop & allow PIN unlock"}
          </span>
        </motion.button>
      </motion.section>

      {/* Dynamic PIN Generator */}
      <section className="sft-card-3d flex flex-col rounded-[28px] p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Active Workshop PIN
          </span>
          <span className="text-[11px] font-semibold text-indigo-600">
            Auto-Rotate: {data.autoRotateMinutes === 0 ? "Off" : `${data.autoRotateMinutes}m`}
          </span>
        </div>

        <div className="sft-well-3d mt-3 flex items-center justify-center rounded-2xl py-4">
          <span className="font-mono text-4xl font-black tracking-[0.28em] text-indigo-700">
            {data.activePin}
          </span>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() =>
            void applyUpdate({
              activePin: generateSixDigitPin(),
              pinVersion: Date.now(),
            })
          }
          className="sft-btn-3d mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold text-slate-700"
        >
          <RefreshCw className="h-4 w-4 text-indigo-600" />
          <span>Rotate PIN Now (Terminates Active Sessions)</span>
        </button>

        <div className="mt-3 flex items-center gap-2">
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
        <p className="mt-2 text-[11px] font-medium text-slate-500">
          Keep this page open and awake while auto-rotation is enabled.
        </p>
      </section>

      {/* Decryption Key Vault & Title */}
      <section className="sft-card-3d flex flex-col gap-3 rounded-[28px] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            <span>Decryption Key Vault</span>
          </div>
          <span
            className={`text-[11px] font-bold ${
              data.decryptionKey.trim() ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {data.decryptionKey.trim() ? "Vault Armed" : "Vault Empty"}
          </span>
        </div>

        <div className="sft-well-3d flex items-center rounded-2xl px-3">
          <input
            type={showKey ? "text" : "password"}
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Paste 64-char Hex AES-256 key from packer-cli"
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
          className="sft-well-3d h-11 w-full rounded-2xl px-3 text-xs font-semibold text-slate-700 outline-none"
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
                workshopTitle: titleInput.trim() || "University Lab Workshop",
              },
              "Vault & workshop title saved to Firebase."
            );
          }}
          className="sft-btn-3d h-11 w-full rounded-2xl text-xs font-bold text-indigo-700"
        >
          Save Vault & Workshop Title
        </button>
      </section>
    </div>
  );
}
