import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import {
  FIRESTORE_COLLECTIONS,
  REQUIRED_FIREBASE_KEYS,
  firebaseConfig,
  getFirebaseConfig,
  isFirebaseConfigured,
} from "./config.js";

let cachedApp = null;
let cachedDb = null;
let cachedAuth = null;

/**
 * Returns the shared Firebase app instance when VITE_FIREBASE_* credentials are present.
 * Returns null in unconfigured demo/test environments.
 */
export function getFirebaseApp() {
  const config = getFirebaseConfig();
  if (!isFirebaseConfigured(config)) return null;
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length ? getApp() : initializeApp(config);
  return cachedApp;
}

/**
 * Returns the Firestore database instance shared across all ERP portals.
 */
export function getFirestoreDb() {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedDb) {
    cachedDb = getFirestore(app);
  }
  return cachedDb;
}

/**
 * Returns the Firebase Auth instance shared across all ERP portals.
 */
export function getFirebaseAuth() {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}

/**
 * Central Firebase integration status shared by all portals.
 */
export function getFirebaseStatus() {
  const config = getFirebaseConfig();
  const configured = isFirebaseConfigured(config);
  const app = configured ? getFirebaseApp() : null;
  return {
    configured,
    initialized: Boolean(app),
    mode: configured ? "firestore-live" : "demo-local-storage",
    projectId: config.projectId || null,
    missingKeys: REQUIRED_FIREBASE_KEYS.filter((key) => !config[key]),
    services: {
      auth: Boolean(app),
      firestore: Boolean(app),
      storage: false,
      messaging: false,
    },
  };
}

export {
  FIRESTORE_COLLECTIONS,
  REQUIRED_FIREBASE_KEYS,
  firebaseConfig,
  getFirebaseConfig,
  isFirebaseConfigured,
};
