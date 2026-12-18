import { initializeApp } from "firebase/app";
import { getDatabase, ref, onValue, get } from "firebase/database";

// Configure via .env (VITE_FIREBASE_*) in workshop-portal/
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "YOUR_API_KEY",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "YOUR_PROJECT.firebaseapp.com",
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "YOUR_PROJECT",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "YOUR_PROJECT.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:000000000000:web:000000000000",
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);

export interface WorkshopPublicState {
  status: "OPEN" | "LOCKED";
  workshopTitle: string;
  pinVersion: number;
}

export function subscribeWorkshopState(
  onUpdate: (state: WorkshopPublicState, connected: boolean) => void,
  onError: (err: Error) => void
): () => void {
  const publicRef = ref(db, "workshop/public");
  const connectedRef = ref(db, ".info/connected");

  let latestConnected = false;
  let latestState: WorkshopPublicState = {
    status: "LOCKED",
    workshopTitle: "University Lab Workshop",
    pinVersion: 0,
  };

  const unsubConn = onValue(connectedRef, (snap) => {
    latestConnected = Boolean(snap.val());
    onUpdate(latestState, latestConnected);
  });

  const unsubPublic = onValue(
    publicRef,
    (snap) => {
      const val = snap.val();
      if (val) {
        latestState = {
          status: val.status === "OPEN" ? "OPEN" : "LOCKED",
          workshopTitle: val.workshopTitle || "University Lab Workshop",
          pinVersion: Number(val.pinVersion || 0),
        };
      }
      onUpdate(latestState, latestConnected);
    },
    (err) => onError(err)
  );

  return () => {
    unsubConn();
    unsubPublic();
  };
}

/**
 * Validates the 6-digit PIN against Firebase RTDB security rules:
 * `/workshop/vault/<pin>/decryptionKey` is only readable when `status == "OPEN"` and `<pin>` matches.
 */
export async function verifyPinAndFetchKey(pin: string): Promise<string> {
  if (!/^\d{6}$/.test(pin)) {
    throw new Error("Enter a 6-digit numeric PIN");
  }
  const keyRef = ref(db, `workshop/vault/${pin}/decryptionKey`);
  try {
    const snap = await get(keyRef);
    const val = snap.val();
    if (!val || typeof val !== "string") {
      throw new Error("Invalid PIN or workshop is currently locked");
    }
    return val;
  } catch {
    throw new Error("Invalid PIN or workshop is currently locked");
  }
}
