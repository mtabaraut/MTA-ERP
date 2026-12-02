import {
  FIRESTORE_COLLECTIONS,
  REQUIRED_FIREBASE_KEYS,
  firebaseConfig,
  isFirebaseConfigured,
} from "./config.js";

/**
 * Central Firebase integration point shared by all portals.
 * Intentionally avoids calling initializeApp until school Firebase credentials
 * and the `firebase` SDK package are installed and validated.
 */
export function getFirebaseStatus() {
  const configured = isFirebaseConfigured();
  return {
    configured,
    mode: configured ? "ready-for-adapter" : "demo-local-storage",
    missingKeys: REQUIRED_FIREBASE_KEYS.filter((key) => !firebaseConfig[key]),
    services: {
      auth: false,
      firestore: false,
      storage: false,
      messaging: false,
    },
  };
}

export {
  FIRESTORE_COLLECTIONS,
  REQUIRED_FIREBASE_KEYS,
  firebaseConfig,
  isFirebaseConfigured,
};
