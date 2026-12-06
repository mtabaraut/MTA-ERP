import { browserSessionPersistence, browserLocalPersistence, setPersistence, signInWithCustomToken, signOut as firebaseSignOut } from "firebase/auth";
import { callBackend, getFirebaseAuth, isFirebaseConfigured } from "../../config/firebase/index.js";
import { closeCloudWorkspace } from "../database/cloudWorkspace.js";
import {
  hydrateDatabaseFromFirestore,
  readDatabase,
  transaction,
  audit,
  uid,
  STORE_KEY,
} from "../database/database.js";
import { STORAGE_KEYS } from "../constants/storageKeys.js";
import { hasClerkPermission } from "../utils/clerkPermissions.js";
import { assertPasswordPolicy } from "../utils/passwordPolicy.js";
import {
  normalizeStudentMobile,
  isValidStudentMobile,
} from "../utils/studentId.js";
import {
  checkRateLimit,
  clearRateLimit,
  recordRateLimitAttempt,
} from "../utils/rateLimiter.js";

const key = STORAGE_KEYS.DEMO_SESSION;
let pendingRecovery = null;
const contextKey = "mta.portal.context";
export const AUTH_EVENT = "mta-session-change";
function notify() {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event(AUTH_EVENT));
}
export async function verifier(password, salt) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 100000,
      salt: encoder.encode(salt),
    },
    material,
    256,
  );
  return Array.from(new Uint8Array(bits), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export function sessionFor(db) {
  let user, ctx;
  try {
    ctx = JSON.parse(sessionStorage.getItem(contextKey) || "null");
    if (isFirebaseConfigured()) {
      const uid = getFirebaseAuth().currentUser?.uid;
      user = db.users.find(u => u.id === uid && u.status === "Active" && u.accountStatus !== "Disabled");
    } else {
      const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
      if (!raw) return null;
      const token = JSON.parse(raw);
      user = db.users.find(u => u.id === token.id && u.status === "Active" && u.revision === token.revision);
    }
  } catch { return null; }
  if (!user) return null;
  const context =
    user.role === "admin" &&
    ctx?.adminId === user.id &&
    (db.teachers.some((t) => t.id === ctx.actingTeacherId) ||
      (["student", "clerk"].includes(ctx.actingRole) &&
        db[ctx.actingRole === "student" ? "students" : "clerks"].some(
          (r) => r.id === ctx.actingProfileId,
        )))
      ? ctx
      : {};
  const profile =
    user.role === "student"
      ? db.students?.find((s) => s.id === user.profileId)
      : null;
  return {
    userId: user.id,
    role: user.role,
    profileId: user.profileId,
    name: user.name || profile?.name || "",
    loginMobile: user.loginMobile || user.studentId || "",
    studentId: user.studentId || profile?.studentId || "",
    authUid: user.authUid || user.uid || profile?.authUid || "",
    accountStatus: user.accountStatus || user.status || "Active",
    googleLinked: Boolean(user.googleLinked),
    googleEmail: user.googleEmail || "",
    googleLinkedAt: user.googleLinkedAt || null,
    mustChangePassword: false,
    passwordChangedAt: user.passwordChangedAt || null,
    lastLoginAt: user.lastLoginAt || null,
    ...context,
  };
}
export const homeFor = (session) =>
  session
    ? session.role === "admin" && session.actingRole
      ? session.actingRole === "clerk"
        ? "/clerk/dashboard"
        : "/" + session.actingRole
      : session.googleLinked === false
        ? "/google-setup"
        : ["admin", "teacher", "clerk"].includes(session.role)
          ? "/" + session.role + "/dashboard"
          : "/" + session.role
    : "/teacher/login";
export function requireAdmin(db) {
  const actor = sessionFor(db);
  if (actor?.role !== "admin" || actor.actingTeacherId || actor.actingProfileId)
    throw Error("Sign in to the Super Admin workspace to make this change.");
  return actor;
}
export function requireClerk(
  db,
  requiredPermission = null,
  { allowPreview = false } = {},
) {
  const actor = sessionFor(db);
  const isClerkUser =
    actor?.role === "clerk" &&
    db.clerks?.some((c) => c.id === actor.profileId && c.status !== "Archived");
  const isAdminActingAsClerk =
    actor?.role === "admin" &&
    actor?.actingRole === "clerk" &&
    db.clerks?.some(
      (c) => c.id === actor.actingProfileId && c.status !== "Archived",
    );
  if (!isClerkUser && !isAdminActingAsClerk) {
    throw Error("Sign in with an active clerk account to continue.");
  }
  if (!allowPreview && actor.mode === "Preview") {
    throw Error("Preview Mode is read-only. Switch to Administrative Mode to save changes.");
  }
  if (requiredPermission && !hasClerkPermission(db, actor, requiredPermission)) {
    throw Error("Your clerk account does not have permission for this action.");
  }
  return {
    ...actor,
    clerkProfileId: isAdminActingAsClerk ? actor.actingProfileId : actor.profileId,
  };
}
export function requireStudent(
  db,
  { allowPreview = false, allowPasswordSetup: _allowPasswordSetup = false } = {},
) {
  const actor = sessionFor(db);
  const studentRecord =
    actor?.role === "student"
      ? db.students?.find((s) => s.id === actor.profileId && s.status !== "Archived")
      : null;
  const userRecord =
    actor?.role === "student"
      ? db.users?.find((u) => u.id === actor.userId && u.status === "Active")
      : null;
  const isStudentUser = Boolean(
    studentRecord &&
      userRecord &&
      userRecord.accountStatus !== "Disabled" &&
      studentRecord.accountStatus !== "Disabled",
  );
  const isAdminPreviewStudent =
    actor?.role === "admin" &&
    actor?.actingRole === "student" &&
    db.students?.some(
      (s) => s.id === actor.actingProfileId && s.status !== "Archived",
    );
  if (!isStudentUser && !isAdminPreviewStudent) {
    throw Error("Sign in with an active student account to continue.");
  }
  if (!allowPreview && actor.mode === "Preview") {
    throw Error(
      "Preview Mode is read-only. Administrators cannot submit student actions on behalf of a student.",
    );
  }
  return {
    ...actor,
    studentId: isAdminPreviewStudent ? actor.actingProfileId : actor.profileId,
  };
}
export const authService = {
  current() {
    return Boolean(this.getSession());
  },
  getSession() {
    try {
      if (isFirebaseConfigured()) return sessionFor(readDatabase());
      return sessionStorage.getItem(key) || localStorage.getItem(key)
        ? sessionFor(readDatabase())
        : null;
    } catch {
      return null;
    }
  },
  async login(identifier, password, remember = false) {
    if (isFirebaseConfigured()) {
      const auth = getFirebaseAuth();
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      const {token} = await callBackend("schoolLogin", {identifier, password});
      sessionStorage.removeItem(contextKey);
      await signInWithCustomToken(auth, token);
      await hydrateDatabaseFromFirestore();
      notify();
      return this.getSession();
    }
    const db = readDatabase();
    const id = String(identifier || "")
      .trim()
      .toLowerCase();
    const normalizedMobile = normalizeStudentMobile(id);
    const rateKey = `login_${normalizedMobile || id || "empty"}`;
    checkRateLimit(rateKey, 10, 15 * 60 * 1000);

    const user = db.users.find(
      (u) =>
        u.loginId?.toLowerCase() === id ||
        (u.role === "teacher" &&
          db.teachers
            .find((t) => t.id === u.profileId)
            ?.email?.toLowerCase() === id) ||
        (u.role === "clerk" &&
          db.clerks?.some(
            (c) =>
              c.id === u.profileId &&
              (c.email?.toLowerCase() === id ||
                c.employeeId?.toLowerCase() === id),
          )) ||
        (u.role === "student" &&
          ((normalizedMobile &&
            (normalizeStudentMobile(u.studentId) === normalizedMobile ||
              normalizeStudentMobile(u.loginId) === normalizedMobile)) ||
            db.students?.some(
              (s) =>
                s.id === u.profileId &&
                ((normalizedMobile &&
                  (normalizeStudentMobile(s.studentId) === normalizedMobile ||
                    normalizeStudentMobile(s.phone) === normalizedMobile)) ||
                  s.admission?.toLowerCase() === id),
            ))),
    );

    const isStudent = user?.role === "student";
    const genericError = isStudent
      ? "Invalid mobile number or password."
      : "Invalid login ID or password.";

    if (
      !user ||
      user.status !== "Active" ||
      user.accountStatus === "Disabled"
    ) {
      recordRateLimitAttempt(rateKey, 15 * 60 * 1000);
      throw Error(genericError);
    }

    const passwordMatches = (await verifier(password, user.salt)) === user.verifier;

    if (!passwordMatches) {
      recordRateLimitAttempt(rateKey, 15 * 60 * 1000);
      throw Error(genericError);
    }

    clearRateLimit(rateKey);
    const now = new Date().toISOString();
    await transaction((txDb) => {
      const target = txDb.users.find((u) => u.id === user.id);
      if (target) target.lastLoginAt = now;
    });

    sessionStorage.removeItem(contextKey);
    sessionStorage.removeItem(key);
    (remember ? localStorage : sessionStorage).setItem(
      key,
      JSON.stringify({ id: user.id, revision: user.revision }),
    );
    notify();
    return this.getSession();
  },
  async logout() {
    if (isFirebaseConfigured()) {
      closeCloudWorkspace();
      sessionStorage.removeItem(contextKey);
      await firebaseSignOut(getFirebaseAuth());
      notify();
      return;
    }
    const tabToken = sessionStorage.getItem(key);
    if (!tabToken || tabToken === localStorage.getItem(key))
      localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    if (localStorage.getItem(key)) sessionStorage.setItem(key, "signed-out");
    sessionStorage.removeItem(contextKey);
    notify();
  },
  async openTeacher(teacherId, mode) {
    if (!["Preview", "Administrative"].includes(mode))
      throw Error("Choose a valid access mode.");
    const ctx = await transaction((db) => {
      const actor = requireAdmin(db);
      if (!db.teachers.some((t) => t.id === teacherId))
        throw Error("Teacher unavailable.");
      audit(
        db,
        { ...actor, actingTeacherId: teacherId },
        "Opened " + mode + " Mode",
        "teachers",
        teacherId,
        null,
        { mode },
      );
      return { adminId: actor.userId, actingTeacherId: teacherId, mode };
    });
    sessionStorage.setItem(contextKey, JSON.stringify(ctx));
    notify();
  },
  async openClerk(clerkId, mode = "Preview") {
    if (!["Preview", "Administrative"].includes(mode))
      throw Error("Choose a valid access mode.");
    const ctx = await transaction((db) => {
      const actor = requireAdmin(db);
      const clerk = db.clerks.find(
        (c) => c.id === clerkId && c.status !== "Archived",
      );
      if (!clerk) throw Error("Clerk unavailable.");
      audit(
        db,
        { ...actor, actingRole: "clerk", actingProfileId: clerkId },
        "Opened clerk " + mode + " Mode",
        "clerks",
        clerkId,
        null,
        { mode },
      );
      return {
        adminId: actor.userId,
        actingRole: "clerk",
        actingProfileId: clerkId,
        mode,
        displayName: clerk.name,
      };
    });
    sessionStorage.setItem(contextKey, JSON.stringify(ctx));
    notify();
  },
  async openPlaceholder(role, profileId) {
    if (!["student", "clerk"].includes(role))
      throw Error("Choose a student or clerk context.");
    const ctx = await transaction((db) => {
      const actor = requireAdmin(db),
        table = role === "student" ? "students" : "clerks";
      const profile = db[table].find((r) => r.id === profileId);
      if (!profile) throw Error("Choose a registered profile.");
      audit(db, actor, "Opened placeholder preview", table, profileId, null, {
        actingRole: role,
        actingProfileId: profileId,
      });
      return {
        adminId: actor.userId,
        actingProfileId: profileId,
        actingRole: role,
        mode: "Preview",
        displayName: profile.name,
      };
    });
    sessionStorage.setItem(contextKey, JSON.stringify(ctx));
    notify();
  },
  exitContext() {
    sessionStorage.removeItem(contextKey);
    notify();
  },
  async changePassword(oldPassword, newPassword) {
    const preDb = readDatabase();
    const preActor = sessionFor(preDb);
    if (!preActor || preActor.actingTeacherId || preActor.actingProfileId)
      throw Error("Sign in to your own account.");
    const preUser = preDb.users.find((x) => x.id === preActor.userId);
    if (!preUser) throw Error("Account record not found.");

    if (preUser.role === "student") {
      assertPasswordPolicy(newPassword, {
        minLength: 12,
        currentPassword: oldPassword,
        forbidValues: [preUser.studentId, preUser.name],
      });
    } else if (String(newPassword || "").length < 8) {
      throw Error("Use at least eight characters.");
    }

    if (isFirebaseConfigured()) {
      const {
        EmailAuthProvider,
        reauthenticateWithCredential,
        updatePassword,
      } = await import("firebase/auth");
      const auth = getFirebaseAuth();
      if (!auth.currentUser?.email) {
        throw Error("Sign in to your own account.");
      }
      const credential = EmailAuthProvider.credential(
        auth.currentUser.email,
        oldPassword,
      );
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
      await callBackend("recordPasswordChangeMetadata", {});
      notify();
      return;
    }
    const now = new Date().toISOString();
    const token = await transaction(async (db) => {
      const actor = sessionFor(db);
      if (!actor || actor.actingTeacherId || actor.actingProfileId)
        throw Error("Sign in to your own account.");
      const u = db.users.find((x) => x.id === actor.userId);
      if ((await verifier(oldPassword, u.salt)) !== u.verifier)
        throw Error("The current password is incorrect.");
      if (u.role === "student" && oldPassword === newPassword)
        throw Error("Choose a new password that differs from your temporary password.");
      u.salt = uid();
      u.verifier = await verifier(newPassword, u.salt);
      u.mustChangePassword = false;
      u.passwordChangeRequired = false;
      u.passwordChangedAt = now;
      if (u.role === "student") {
        u.accountStatus = "Active";
        const stu = db.students.find((s) => s.id === u.profileId);
        if (stu) stu.accountStatus = "Active";
      }
      u.revision++;
      audit(db, actor, "Changed account password", "users", u.id);
      return JSON.stringify({ id: u.id, revision: u.revision });
    });
    (sessionStorage.getItem(key) ? sessionStorage : localStorage).setItem(
      key,
      token,
    );
    notify();
  },

  async linkGoogleAccount({ googleEmail = "", googleProviderUid = "" } = {}) {
    if (isFirebaseConfigured()) {
      const { GoogleAuthProvider, linkWithPopup } = await import("firebase/auth");
      const auth = getFirebaseAuth();
      if (!auth.currentUser) {
        throw Error("Sign in to your ERP account first.");
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await linkWithPopup(auth.currentUser, provider);
      const result = await callBackend("completeGoogleAccountLink", {});
      notify();
      return result;
    }

    const cleanEmail = String(googleEmail || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      throw Error("Select a valid Google account to link.");
    }
    const now = new Date().toISOString();
    const result = await transaction(async (db) => {
      const actor = sessionFor(db);
      if (!actor || actor.actingTeacherId || actor.actingProfileId) {
        throw Error("Sign in to your own ERP account.");
      }
      const u = db.users.find((x) => x.id === actor.userId);
      if (!u) throw Error("Account not found.");
      u.googleLinked = true;
      u.googleEmail = cleanEmail;
      u.recoveryEmail = cleanEmail;
      u.googleProviderUid = String(googleProviderUid || `google-${u.id}`);
      u.googleLinkedAt = now;
      if (u.role === "student") {
        const stu = db.students?.find((s) => s.id === u.profileId);
        if (stu) {
          stu.googleLinked = true;
          stu.googleEmail = cleanEmail;
          stu.recoveryEmail = cleanEmail;
        }
      }
      audit(db, actor, "Linked Google recovery account", "users", u.id);
      return { ok: true, googleLinked: true, googleEmail: cleanEmail };
    });
    notify();
    return result;
  },

  async verifyGoogleForRecovery({
    mobile = "",
    googleEmail = "",
    googleProviderUid = "",
  } = {}) {
    const normalizedMobile = normalizeStudentMobile(mobile);
    if (!isValidStudentMobile(normalizedMobile)) {
      throw Error("Enter a valid 10-digit registered mobile number.");
    }
    if (isFirebaseConfigured()) {
      const { GoogleAuthProvider, signInWithPopup } = await import("firebase/auth");
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
      return await callBackend("verifyGoogleRecovery", {
        mobile: normalizedMobile,
      });
    }

    const cleanEmail = String(googleEmail || "").trim().toLowerCase();
    const db = await transaction(async (d) => d);
    const user = (db.users || []).find(
      (u) =>
        (u.loginMobile === normalizedMobile ||
          u.studentId === normalizedMobile ||
          normalizeStudentMobile(u.mobile || "") === normalizedMobile) &&
        u.status === "Active" &&
        u.accountStatus !== "Disabled",
    );
    if (!user || !user.googleLinked) {
      throw Error("This Google account does not match the registered ERP account.");
    }
    const emailMatches =
      cleanEmail && user.googleEmail?.toLowerCase() === cleanEmail;
    const uidMatches =
      googleProviderUid && user.googleProviderUid === googleProviderUid;
    if (!emailMatches && !uidMatches) {
      throw Error("This Google account does not match the registered ERP account.");
    }
    pendingRecovery = {
      userId: user.id,
      mobile: normalizedMobile,
      verifiedAt: Date.now(),
    };
    return { ok: true, verified: true };
  },

  async resetPasswordAfterGoogleRecovery({ mobile = "", newPassword = "" } = {}) {
    const cleanPassword = String(newPassword || "");
    if (cleanPassword.length < 8) {
      throw Error("Use at least eight characters.");
    }
    if (isFirebaseConfigured()) {
      const { signOut } = await import("firebase/auth");
      await callBackend("resetPasswordAfterGoogleRecovery", {
        newPassword: cleanPassword,
      });
      await signOut(getFirebaseAuth());
      return { ok: true };
    }

    const normalizedMobile = normalizeStudentMobile(mobile);
    if (
      !pendingRecovery ||
      pendingRecovery.mobile !== normalizedMobile ||
      Date.now() - pendingRecovery.verifiedAt > 10 * 60 * 1000
    ) {
      throw Error("Google recovery verification has expired. Please verify again.");
    }
    const now = new Date().toISOString();
    await transaction(async (db) => {
      const u = db.users.find((x) => x.id === pendingRecovery.userId);
      if (!u) throw Error("Account not found.");
      u.salt = uid();
      u.verifier = await verifier(cleanPassword, u.salt);
      u.mustChangePassword = false;
      u.passwordChangeRequired = false;
      u.passwordChangedAt = now;
      u.revision = (u.revision || 0) + 1;
      audit(db, { userId: u.id, role: u.role }, "Reset password via Google recovery", "users", u.id);
    });
    pendingRecovery = null;
    notify();
    return { ok: true };
  },
};
export function subscribeSession(fn) {
  const sync = (e) => {
    if (!e.key || e.key === key || e.key === STORE_KEY) fn();
  };
  window.addEventListener("storage", sync);
  window.addEventListener(AUTH_EVENT, fn);
  window.addEventListener("mta-workspace-change", fn);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener(AUTH_EVENT, fn);
    window.removeEventListener("mta-workspace-change", fn);
  };
}
