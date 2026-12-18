import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { getDatabase, ref, onValue, update } from "firebase/database";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "YOUR_API_KEY",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "YOUR_PROJECT.firebaseapp.com",
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "YOUR_PROJECT",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "YOUR_PROJECT.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:000000000000:web:000000000000",
};

export const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL || "";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

export async function signInAdmin() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function signOutAdmin() {
  return signOut(auth);
}

export interface AdminWorkshopData {
  status: "OPEN" | "LOCKED";
  workshopTitle: string;
  activePin: string;
  decryptionKey: string;
  keyV1: string;
  pinVersion: number;
  autoRotateMinutes: 0 | 15 | 30;
}

export function generateSixDigitPin(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

export function subscribeAdminState(
  onData: (data: AdminWorkshopData) => void,
  onError: (err: Error) => void
): () => void {
  const pubRef = ref(db, "workshop/public");
  const admRef = ref(db, "workshop/admin");

  let pub: Record<string, unknown> = {};
  let adm: Record<string, unknown> = {};
  let pubLoaded = false;
  let admLoaded = false;

  const emit = () => {
    if (!pubLoaded || !admLoaded) return;
    onData({
      status: pub.status === "OPEN" ? "OPEN" : "LOCKED",
      workshopTitle:
        typeof pub.workshopTitle === "string" && pub.workshopTitle
          ? pub.workshopTitle
          : "University Lab Workshop",
      pinVersion: Number(pub.pinVersion || 0),
      activePin:
        typeof adm.activePin === "string" && /^\d{6}$/.test(adm.activePin)
          ? adm.activePin
          : "------",
      decryptionKey:
        typeof adm.decryptionKey === "string" ? adm.decryptionKey : "",
      keyV1: typeof adm.keyV1 === "string" ? adm.keyV1 : "",
      autoRotateMinutes: ([0, 15, 30].includes(Number(adm.autoRotateMinutes))
        ? Number(adm.autoRotateMinutes)
        : 0) as 0 | 15 | 30,
    });
  };

  const unsubPub = onValue(
    pubRef,
    (snap) => {
      pub = (snap.val() as Record<string, unknown>) || {};
      pubLoaded = true;
      emit();
    },
    onError
  );

  const unsubAdm = onValue(
    admRef,
    (snap) => {
      adm = (snap.val() as Record<string, unknown>) || {};
      admLoaded = true;
      emit();
    },
    onError
  );

  return () => {
    unsubPub();
    unsubAdm();
  };
}

/**
 * Atomically updates `/workshop/public`, `/workshop/admin`, and `/workshop/vault`.
 * When `status === "LOCKED"`, `/workshop/vault` is wiped completely so no lab PC can decrypt.
 */
export async function syncWorkshopState(next: AdminWorkshopData): Promise<void> {
  const updates: Record<string, unknown> = {
    "workshop/public/status": next.status,
    "workshop/public/workshopTitle": next.workshopTitle,
    "workshop/public/pinVersion": next.pinVersion,
    "workshop/admin/activePin": next.activePin,
    "workshop/admin/decryptionKey": next.decryptionKey,
    "workshop/admin/keyV1": next.keyV1,
    "workshop/admin/autoRotateMinutes": next.autoRotateMinutes,
    "workshop/vault":
      next.status === "OPEN" && next.decryptionKey.trim().length > 0
        ? {
            [next.activePin]: {
              decryptionKey: next.decryptionKey.trim(),
            },
          }
        : null,
  };

  await update(ref(db), updates);
}
