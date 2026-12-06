import crypto from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

import { throttle as enforceRateLimit } from "./identity.js";
export { schoolLogin, changeSchoolPassword, recoverSchoolPassword, registerSchoolPerson } from "./identity.js";
initializeApp();
const MIN_PASSWORD_LENGTH = 12;

function normalizeStudentMobile(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

function isValidStudentMobile(value) {
  return /^[6-9]\d{9}$/.test(normalizeStudentMobile(value));
}

function studentIdToAuthEmail(mobile) {
  return `${normalizeStudentMobile(mobile)}@student.mta.local`;
}

async function requireActor(request, db, allowedRoles = ["admin"]) {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const snap = await db.collection("users").doc(request.auth.uid).get();
  if (!snap.exists) {
    throw new HttpsError("permission-denied", "Staff account not found.");
  }
  const data = snap.data() || {};
  if (!allowedRoles.includes(data.role) || data.status !== "Active") {
    throw new HttpsError("permission-denied", "Insufficient permissions.");
  }
  return { uid: request.auth.uid, ...data };
}

function generateSecureTemporaryPassword(length = 14) {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*?";
  const all = upper + lower + digits + symbols;

  const pick = (pool) => pool[crypto.randomInt(pool.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < Math.max(MIN_PASSWORD_LENGTH, length)) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

async function verifyCaller(db, authContext, requiredClerkPermission = null) {
  if (!authContext?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const userSnap = await db.collection("users").doc(authContext.uid).get();
  const userDoc = userSnap.exists ? userSnap.data() : null;
  const role = userDoc?.role;
  const active =
    userDoc &&
    (userDoc.status === "Active" &&
      userDoc.accountStatus !== "Disabled" &&
      userDoc.accountStatus !== "Inactive");
  if (!active) {
    throw new HttpsError("permission-denied", "Your account is inactive.");
  }

  if (role === "admin") {
    return { uid: authContext.uid, role: "admin", userDoc };
  }
  if (role === "clerk") {
    const perms = Array.isArray(userDoc?.permissions) ? userDoc.permissions : [];
    if (requiredClerkPermission && !perms.includes(requiredClerkPermission)) {
      throw new HttpsError(
        "permission-denied",
        "Your clerk account lacks permission for this action.",
      );
    }
    return { uid: authContext.uid, role: "clerk", userDoc };
  }
  throw new HttpsError(
    "permission-denied",
    "Only Super Admin or explicitly authorised Clerks may perform this action.",
  );
}

async function writeAuditLog(db, actor, action, entityType, entityId, metadata = {}, reason = "") {
  const cleanMeta = { ...metadata };
  delete cleanMeta.temporaryPassword;
  delete cleanMeta.password;
  delete cleanMeta.currentPassword;
  delete cleanMeta.newPassword;
  await db.collection("auditLogs").add({
    id: crypto.randomUUID(),
    actorId: actor.uid,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    metadata: cleanMeta,
    reason,
    timestamp: FieldValue.serverTimestamp(),
  });
}

export const adminResetStudentPassword = onCall(async (request) => {
  const db = getFirestore();
  const auth = getAuth();
  const actor = await verifyCaller(db, request.auth, "students.resetPassword");

  const { profileId, reason, identityVerified } = request.data || {};
  if (!profileId || !String(reason || "").trim() || !identityVerified) {
    throw new HttpsError(
      "invalid-argument",
      "Verify student/guardian identity and enter a reset reason.",
    );
  }

  await enforceRateLimit(`reset_${actor.uid}_${profileId}`, 6, 15 * 60 * 1000);

  const studentRef = db.collection("students").doc(String(profileId));
  const studentSnap = await studentRef.get();
  if (!studentSnap.exists) {
    throw new HttpsError("not-found", "Student record not found.");
  }
  const student = studentSnap.data();
  const usersSnap = await db
    .collection("users")
    .where("profileId", "==", profileId)
    .where("role", "==", "student")
    .limit(1)
    .get();

  if (usersSnap.empty) {
    throw new HttpsError("failed-precondition", "Student portal account is not provisioned yet.");
  }

  const userDocRef = usersSnap.docs[0].ref;
  const userDoc = usersSnap.docs[0].data();
  const uid = userDoc.uid || usersSnap.docs[0].id;
  const temporaryPassword = generateSecureTemporaryPassword(14);

  await auth.updateUser(uid, { password: temporaryPassword });
  await auth.revokeRefreshTokens(uid);
  await auth.setCustomUserClaims(uid, {
    role: "student",
    studentId: student.studentId || userDoc.studentId,
    profileId,
    mustChangePassword: true,
  });

  const batch = db.batch();
  batch.update(userDocRef, {
    mustChangePassword: true,
    passwordChangeRequired: true,
    accountStatus: "Password Setup Pending",
    lastResetAt: FieldValue.serverTimestamp(),
    revision: FieldValue.increment(1),
    updatedAt: FieldValue.serverTimestamp(),
  });
  batch.set(
    studentRef,
    {
      accountStatus: "Password Setup Pending",
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await batch.commit();

  await writeAuditLog(
    db,
    actor,
    "Reset student password",
    "students",
    profileId,
    { studentId: student.studentId, authUid: uid, tokensRevoked: true },
    String(reason).trim(),
  );

  return {
    studentId: student.studentId,
    temporaryPassword,
    accountStatus: "Password Setup Pending",
  };
});

/**
 * Activate, deactivate, force password setup, or revoke active sessions for a student.
 */
export const adminManageStudentAccount = onCall(async (request) => {
  const db = getFirestore();
  const auth = getAuth();
  const actor = await verifyCaller(db, request.auth, "students.manageAccounts");
  const { profileId, action, reason } = request.data || {};
  if (!profileId || !action || !String(reason || "").trim()) {
    throw new HttpsError("invalid-argument", "Choose an action and provide an audit reason.");
  }

  const studentRef = db.collection("students").doc(String(profileId));
  const usersSnap = await db
    .collection("users")
    .where("profileId", "==", profileId)
    .where("role", "==", "student")
    .limit(1)
    .get();
  if (usersSnap.empty) {
    throw new HttpsError("not-found", "Student account record not found.");
  }

  const userRef = usersSnap.docs[0].ref;
  const userDoc = usersSnap.docs[0].data();
  const uid = userDoc.uid || usersSnap.docs[0].id;

  const userPatch = {
    revision: FieldValue.increment(1),
    updatedAt: FieldValue.serverTimestamp(),
  };
  let nextAccountStatus = userDoc.accountStatus || "Active";

  if (action === "deactivate") {
    await auth.updateUser(uid, { disabled: true });
    await auth.revokeRefreshTokens(uid);
    userPatch.status = "Inactive";
    userPatch.accountStatus = "Disabled";
    nextAccountStatus = "Disabled";
  } else if (action === "activate") {
    await auth.updateUser(uid, { disabled: false });
    userPatch.status = "Active";
    nextAccountStatus = userDoc.mustChangePassword ? "Password Setup Pending" : "Active";
    userPatch.accountStatus = nextAccountStatus;
  } else if (action === "requirePasswordChange") {
    await auth.revokeRefreshTokens(uid);
    await auth.setCustomUserClaims(uid, {
      role: "student",
      studentId: userDoc.studentId,
      profileId,
      mustChangePassword: true,
    });
    userPatch.mustChangePassword = true;
    userPatch.passwordChangeRequired = true;
    userPatch.accountStatus = "Password Setup Pending";
    nextAccountStatus = "Password Setup Pending";
  } else if (action === "revokeSessions") {
    await auth.revokeRefreshTokens(uid);
  } else {
    throw new HttpsError("invalid-argument", "Unsupported student account action.");
  }

  const batch = db.batch();
  batch.update(userRef, userPatch);
  batch.set(
    studentRef,
    { accountStatus: nextAccountStatus, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  await batch.commit();

  await writeAuditLog(
    db,
    actor,
    `Student account ${action}`,
    "students",
    profileId,
    { studentId: userDoc.studentId, action },
    String(reason).trim(),
  );

  return { ok: true, accountStatus: nextAccountStatus };
});

/**
 * Provision a Firebase Auth account for Student, Teacher, or Clerk.
 * Sets googleLinked: false, mustChangePassword: false, and never stores plaintext passwords.
 */
export const provisionUserAccount = onCall(async (request) => {
  const db = getFirestore();
  const auth = getAuth();
  const actor = await requireActor(request, db, ["admin", "clerk"]);
  const {
    role = "student",
    profileId = "",
    name = "",
    mobile = "",
    initialPassword = "",
  } = request.data || {};

  const normalizedRole = String(role).trim().toLowerCase();
  if (!["student", "teacher", "clerk"].includes(normalizedRole)) {
    throw new HttpsError("invalid-argument", "Unsupported user role.");
  }

  const normalizedMobile = normalizeStudentMobile(mobile);
  if (!isValidStudentMobile(normalizedMobile)) {
    throw new HttpsError("invalid-argument", "A valid 10-digit mobile number is required.");
  }

  const cleanPassword = String(initialPassword || "").trim();
  if (cleanPassword.length < 8) {
    throw new HttpsError("invalid-argument", "Initial password must be at least 8 characters.");
  }

  const authEmail = studentIdToAuthEmail(normalizedMobile);
  const existingUsers = await db
    .collection("users")
    .where("loginMobile", "==", normalizedMobile)
    .limit(1)
    .get();
  if (!existingUsers.empty) {
    throw new HttpsError("already-exists", "An account with this mobile number already exists.");
  }

  let userRecord;
  try {
    userRecord = await auth.createUser({
      email: authEmail,
      password: cleanPassword,
      displayName: String(name || normalizedMobile).trim(),
      disabled: false,
    });
  } catch (err) {
    if (err?.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "An authentication account for this mobile number already exists.");
    }
    throw new HttpsError("internal", err?.message || "Failed to create Firebase Auth account.");
  }

  const claims = {
    role: normalizedRole,
    profileId: String(profileId || userRecord.uid).trim(),
    ...(normalizedRole === "student" ? { studentId: normalizedMobile } : {}),
  };
  await auth.setCustomUserClaims(userRecord.uid, claims);

  await db.collection("users").doc(userRecord.uid).set({
    authUid: userRecord.uid,
    role: normalizedRole,
    profileId: claims.profileId,
    ...(normalizedRole === "student" ? { studentId: normalizedMobile } : {}),
    name: String(name || "").trim(),
    loginMobile: normalizedMobile,
    authEmail,
    googleLinked: false,
    googleEmail: "",
    googleProviderUid: "",
    googleLinkedAt: null,
    mustChangePassword: false,
    passwordChangeRequired: false,
    passwordChangedAt: null,
    accountStatus: "Active",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await writeAuditLog(
    db,
    actor,
    `Provisioned ${normalizedRole} account`,
    "users",
    userRecord.uid,
    { role: normalizedRole, loginMobile: normalizedMobile, profileId: claims.profileId },
    "Automatic account provisioning",
  );

  return {
    ok: true,
    uid: userRecord.uid,
    role: normalizedRole,
    loginMobile: normalizedMobile,
    googleLinked: false,
  };
});

/**
 * Complete one-time Google Account linking after client linkWithPopup/linkWithRedirect.
 * Verifies the Google provider directly from Firebase Admin Auth and persists verified metadata.
 */
export const completeGoogleAccountLink = onCall(async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const db = getFirestore();
  const auth = getAuth();
  const uid = request.auth.uid;

  const userRecord = await auth.getUser(uid);
  const googleProvider = (userRecord.providerData || []).find(
    (provider) => provider.providerId === "google.com",
  );
  if (!googleProvider) {
    throw new HttpsError(
      "failed-precondition",
      "No Google account is linked to this Firebase Auth user.",
    );
  }

  const googleEmail = String(googleProvider.email || "").trim().toLowerCase();
  const googleProviderUid = String(googleProvider.uid || "").trim();
  const userRef = db.collection("users").doc(uid);
  const userSnap = await userRef.get();
  const userData = userSnap.exists ? userSnap.data() : {};

  await userRef.set(
    {
      authUid: uid,
      googleLinked: true,
      googleEmail,
      googleProviderUid,
      recoveryEmail: googleEmail,
      googleLinkedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  if (userData?.role === "student" && userData?.profileId) {
    await db
      .collection("students")
      .doc(String(userData.profileId))
      .set(
        {
          googleLinked: true,
          googleEmail,
          recoveryEmail: googleEmail,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
  }

  return {
    ok: true,
    googleLinked: true,
    googleEmail,
  };
});

/**
 * Verify that the currently signed-in Google account matches the ERP account for the given mobile number.
 */
export const verifyGoogleRecovery = onCall(async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Google verification is required.");
  }
  const db = getFirestore();
  const auth = getAuth();
  const normalizedMobile = normalizeStudentMobile(request.data?.mobile);
  if (!isValidStudentMobile(normalizedMobile)) {
    throw new HttpsError("invalid-argument", "Enter a valid 10-digit registered mobile number.");
  }

  const snap = await db
    .collection("users")
    .where("loginMobile", "==", normalizedMobile)
    .limit(1)
    .get();

  if (snap.empty) {
    throw new HttpsError(
      "permission-denied",
      "This Google account does not match the registered ERP account.",
    );
  }

  const targetDoc = snap.docs[0];
  const targetData = targetDoc.data() || {};
  if (targetDoc.id !== request.auth.uid || !targetData.googleLinked) {
    throw new HttpsError(
      "permission-denied",
      "This Google account does not match the registered ERP account.",
    );
  }

  const userRecord = await auth.getUser(request.auth.uid);
  const googleProvider = (userRecord.providerData || []).find(
    (p) => p.providerId === "google.com",
  );
  if (
    !googleProvider ||
    (targetData.googleProviderUid &&
      googleProvider.uid !== targetData.googleProviderUid)
  ) {
    throw new HttpsError(
      "permission-denied",
      "This Google account does not match the registered ERP account.",
    );
  }

  await targetDoc.ref.set(
    {
      recoveryVerifiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { ok: true, verified: true };
});

/**
 * Reset Firebase Auth password after Google recovery verification and revoke old sessions.
 */
export const resetPasswordAfterGoogleRecovery = onCall(async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const db = getFirestore();
  const auth = getAuth();
  const uid = request.auth.uid;
  const newPassword = String(request.data?.newPassword || "");

  if (newPassword.length < 8) {
    throw new HttpsError("invalid-argument", "Password must be at least 8 characters.");
  }

  const userRef = db.collection("users").doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "ERP account not found.");
  }
  const userData = userSnap.data() || {};
  if (!userData.googleLinked || !userData.recoveryVerifiedAt) {
    throw new HttpsError("failed-precondition", "Google recovery verification is required first.");
  }

  await auth.updateUser(uid, { password: newPassword });
  await auth.revokeRefreshTokens(uid);

  await userRef.set(
    {
      passwordChangedAt: FieldValue.serverTimestamp(),
      recoveryVerifiedAt: null,
      mustChangePassword: false,
      passwordChangeRequired: false,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { ok: true };
});

/**
 * Record passwordChangedAt after a voluntary in-portal password change.
 */
export const recordPasswordChangeMetadata = onCall(async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const db = getFirestore();
  await db.collection("users").doc(request.auth.uid).set(
    {
      passwordChangedAt: FieldValue.serverTimestamp(),
      mustChangePassword: false,
      passwordChangeRequired: false,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  return { ok: true };
});


export { syncTeacherAccess, syncStudentAttendance } from "./projections.js";
export { uploadSchoolAsset, deliverSchoolAsset, setStudentPhoto } from "./assets.js";
