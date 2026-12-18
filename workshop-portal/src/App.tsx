import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  subscribeWorkshopState,
  verifyPinAndFetchKey,
  type WorkshopPublicState,
} from "./lib/firebase";
import { TitleBar } from "./components/TitleBar";
import { LockScreen } from "./components/LockScreen";
import { WorkspaceBar } from "./components/WorkspaceBar";

interface DecryptionProgressPayload {
  percent: number;
  stage: string;
}

interface SessionEndedPayload {
  reason: string;
}

export default function App() {
  const [workshopState, setWorkshopState] = useState<WorkshopPublicState>({
    status: "LOCKED",
    workshopTitle: "University Lab Workshop",
    pinVersion: 0,
  });
  const [connected, setConnected] = useState(false);
  const [phase, setPhase] = useState<"IDLE" | "VERIFYING" | "DECRYPTING">("IDLE");
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressStage, setProgressStage] = useState("Preparing...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [sessionActive, setSessionActive] = useState(false);
  const [antigravityRunning, setAntigravityRunning] = useState(false);
  const [launchingAntigravity, setLaunchingAntigravity] = useState(false);
  const [startedAt, setStartedAt] = useState<number>(Date.now());

  const unlockedPinVersionRef = useRef<number | null>(null);
  const sessionActiveRef = useRef(false);
  sessionActiveRef.current = sessionActive;

  const triggerRemoteLock = useCallback(async (reason: string) => {
    try {
      await invoke("lock_and_wipe", { reason });
    } catch (e) {
      console.error("Failed to invoke lock_and_wipe:", e);
    }
    unlockedPinVersionRef.current = null;
    setSessionActive(false);
    setAntigravityRunning(false);
    setLaunchingAntigravity(false);
    setPhase("IDLE");
    setProgressPercent(0);
    setLockNotice(reason);
  }, []);

  // Disable browser reload/devtools/context-menu shortcuts (Ctrl+R, F5, Ctrl+Shift+R/I, F12, etc.)
  useEffect(() => {
    const blockKeys = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === "F5" ||
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) && (key === "r" || key === "u" || key === "p")) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === "i" || key === "j" || key === "c" || key === "r"))
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const blockContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    window.addEventListener("keydown", blockKeys, { capture: true });
    window.addEventListener("contextmenu", blockContextMenu, { capture: true });
    return () => {
      window.removeEventListener("keydown", blockKeys, { capture: true });
      window.removeEventListener("contextmenu", blockContextMenu, { capture: true });
    };
  }, []);

  useEffect(() => {
    const unsubFirebase = subscribeWorkshopState(
      (nextState, isConn) => {
        setWorkshopState(nextState);
        setConnected(isConn);

        // Remote Kill-Switch: if status becomes LOCKED or pinVersion rotates while active
        if (sessionActiveRef.current) {
          if (nextState.status !== "OPEN") {
            void triggerRemoteLock("Session Locked by Instructor");
          } else if (
            unlockedPinVersionRef.current !== null &&
            nextState.pinVersion !== unlockedPinVersionRef.current
          ) {
            void triggerRemoteLock("Workshop PIN rotated by Instructor — Session Locked");
          }
        }
      },
      (err) => {
        setErrorMsg(err.message);
      }
    );

    const unlistenProgressPromise = listen<DecryptionProgressPayload>(
      "decryption-progress",
      (event) => {
        setProgressPercent(event.payload.percent);
        setProgressStage(event.payload.stage);
      }
    );

    const unlistenEndedPromise = listen<SessionEndedPayload>(
      "session-ended",
      (event) => {
        unlockedPinVersionRef.current = null;
        setSessionActive(false);
        setAntigravityRunning(false);
        setLaunchingAntigravity(false);
        setPhase("IDLE");
        setProgressPercent(0);
        setLockNotice(event.payload.reason);
      }
    );

    const unlistenAgyExitedPromise = listen("antigravity-exited", () => {
      setAntigravityRunning(false);
      setLaunchingAntigravity(false);
    });

    return () => {
      unsubFirebase();
      void unlistenProgressPromise.then((fn) => fn());
      void unlistenEndedPromise.then((fn) => fn());
      void unlistenAgyExitedPromise.then((fn) => fn());
    };
  }, [triggerRemoteLock]);

  // Offline fail-safe: lock workspace if disconnected from Firebase for 30s during an active session
  useEffect(() => {
    if (!sessionActive || connected) {
      return;
    }

    const timer = window.setTimeout(() => {
      void triggerRemoteLock("Connection to instructor lost — workspace locked");
    }, 30_000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [sessionActive, connected, triggerRemoteLock]);

  // Max session duration fail-safe: lock workspace after 120 minutes
  useEffect(() => {
    if (!sessionActive) {
      return;
    }

    const timer = window.setTimeout(() => {
      void triggerRemoteLock("Maximum session duration (120m) reached — workspace locked");
    }, 120 * 60 * 1000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [sessionActive, triggerRemoteLock]);

  const handleSubmitPin = useCallback(
    async (pin: string) => {
      setErrorMsg(null);
      setLockNotice(null);
      setPhase("VERIFYING");

      try {
        const decryptionKey = await verifyPinAndFetchKey(pin);
        unlockedPinVersionRef.current = workshopState.pinVersion;
        setPhase("DECRYPTING");
        setProgressPercent(1);
        setProgressStage("Decrypting runtime.pak...");

        await invoke("unlock_workspace", { decryptionKey });
        setStartedAt(Date.now());
        setSessionActive(true);
        setAntigravityRunning(false);
        setPhase("IDLE");
      } catch (err) {
        unlockedPinVersionRef.current = null;
        setPhase("IDLE");
        setProgressPercent(0);
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    },
    [workshopState.pinVersion]
  );

  const handleLaunchAntigravity = useCallback(async () => {
    setLaunchingAntigravity(true);
    try {
      await invoke("launch_antigravity");
      setAntigravityRunning(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLaunchingAntigravity(false);
    }
  }, []);

  if (sessionActive) {
    return (
      <WorkspaceBar
        workshopTitle={workshopState.workshopTitle}
        startedAt={startedAt}
        antigravityRunning={antigravityRunning}
        launchingAntigravity={launchingAntigravity}
        onLaunchAntigravity={() => void handleLaunchAntigravity()}
        onManualLock={() => void triggerRemoteLock("Locked manually on workstation")}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#e6ecf4]">
      <TitleBar
        workshopTitle={workshopState.workshopTitle}
        connected={connected}
        status={workshopState.status}
      />
      <LockScreen
        workshopTitle={workshopState.workshopTitle}
        workshopStatus={workshopState.status}
        connected={connected}
        phase={phase}
        progressPercent={progressPercent}
        progressStage={progressStage}
        errorMsg={errorMsg}
        lockNotice={lockNotice}
        onSubmitPin={handleSubmitPin}
      />
    </div>
  );
}
