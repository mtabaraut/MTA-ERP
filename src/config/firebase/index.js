import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { readEnv } from "../../shared/utils/env.js";
import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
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
let functionsInstance;
function emulate() {
  if (readEnv("VITE_FIREBASE_EMULATORS") !== "true") return false;
  if (!import.meta.env?.DEV || !getFirebaseConfig().projectId.startsWith("demo-"))
    throw Error("Emulators require a development build and a demo project ID.");
  return true;
}
export function callBackend(name, data) {
  const app = getFirebaseApp();
  if (!app) throw Error("Firebase configuration is required.");
  if (!functionsInstance) {
    functionsInstance = getFunctions(app);
    if (emulate()) connectFunctionsEmulator(functionsInstance, "127.0.0.1", 5001);
  }
  return httpsCallable(functionsInstance, name)(data).then(result => result.data);
}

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
    if (emulate()) connectFirestoreEmulator(cachedDb, "127.0.0.1", 8080);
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
    if (emulate()) connectAuthEmulator(cachedAuth, "http://127.0.0.1:9099", {disableWarnings:true});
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
