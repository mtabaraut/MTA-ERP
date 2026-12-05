import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { getFirestoreDb } from "../../config/firebase/index.js";

const FIRESTORE_BATCH_LIMIT = 450;

/**
 * Recursively strips `undefined` values because Firestore rejects `undefined` fields.
 */
export function sanitizeForFirestore(value) {
  if (value === undefined) return null;
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item));
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    // Preserve Firestore sentinels (serverTimestamp, Timestamp, etc.)
    return value;
  }
  const result = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined) {
      result[k] = sanitizeForFirestore(v);
    }
  }
  return result;
}

function requireFirestore(dbOverride) {
  const db = dbOverride || getFirestoreDb();
  if (!db) {
    throw new Error(
      "Firestore is not initialized. Provide VITE_FIREBASE_* credentials in .env.local.",
    );
  }
  return db;
}

function formatFirestoreError(err) {
  if (err?.code === "permission-denied") {
    return new Error(
      "Firestore permission denied. Update your Firestore Security Rules in Firebase Console (Firestore Database -> Rules) to allow access.",
    );
  }
  return err;
}

export async function getDocument(collectionName, docId, dbOverride) {
  const db = requireFirestore(dbOverride);
  try {
    const snap = await getDoc(doc(db, collectionName, String(docId)));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
  } catch (err) {
    throw formatFirestoreError(err);
  }
}

export async function setDocument(
  collectionName,
  docId,
  data,
  { merge = true, includeTimestamps = true, db: dbOverride } = {},
) {
  const db = requireFirestore(dbOverride);
  const payload = sanitizeForFirestore({
    ...data,
    ...(includeTimestamps ? { updatedAt: serverTimestamp() } : {}),
  });
  try {
    await setDoc(doc(db, collectionName, String(docId)), payload, { merge });
    return { id: String(docId), ...data };
  } catch (err) {
    throw formatFirestoreError(err);
  }
}

export async function updateDocument(collectionName, docId, data, dbOverride) {
  const db = requireFirestore(dbOverride);
  const payload = sanitizeForFirestore({
    ...data,
    updatedAt: serverTimestamp(),
  });
  try {
    await updateDoc(doc(db, collectionName, String(docId)), payload);
  } catch (err) {
    throw formatFirestoreError(err);
  }
}

export async function deleteDocument(collectionName, docId, dbOverride) {
  const db = requireFirestore(dbOverride);
  try {
    await deleteDoc(doc(db, collectionName, String(docId)));
  } catch (err) {
    throw formatFirestoreError(err);
  }
}

export async function listCollection(
  collectionName,
  constraints = [],
  dbOverride,
) {
  const db = requireFirestore(dbOverride);
  const ref = collection(db, collectionName);
  const q = constraints.length > 0 ? query(ref, ...constraints) : ref;
  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    throw formatFirestoreError(err);
  }
}

export function subscribeCollection(
  collectionName,
  constraints = [],
  onData,
  onError,
  dbOverride,
) {
  const db = requireFirestore(dbOverride);
  const ref = collection(db, collectionName);
  const q = constraints.length > 0 ? query(ref, ...constraints) : ref;
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError,
  );
}

export function subscribeDocument(
  collectionName,
  docId,
  onData,
  onError,
  dbOverride,
) {
  const db = requireFirestore(dbOverride);
  return onSnapshot(
    doc(db, collectionName, String(docId)),
    (snap) => {
      onData(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    },
    onError,
  );
}

/**
 * Commits an arbitrary number of `{ type: "set" | "delete", collection, id, data, merge }`
 * operations in safe chunks below Firestore's 500-operation batch limit.
 */
export async function batchCommit(operations, dbOverride) {
  if (!Array.isArray(operations) || operations.length === 0) return 0;
  const db = requireFirestore(dbOverride);

  for (let i = 0; i < operations.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = operations.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, op.collection, String(op.id));
      if (op.type === "delete") {
        batch.delete(ref);
      } else {
        const payload = sanitizeForFirestore(op.data);
        batch.set(ref, payload, { merge: op.merge ?? false });
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      throw formatFirestoreError(err);
    }
  }
  return operations.length;
}
