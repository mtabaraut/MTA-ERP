import {
  readDatabase,
  transaction,
  audit,
  uid,
  STORE_KEY,
} from "../database/database.js";
import { STORAGE_KEYS } from "../constants/storageKeys.js";
import {
  DEMO_CLERK_IDENTITY,
  DEMO_STUDENT_IDENTITY,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_IDENTITY,
} from "../constants/demoAuth.js";
import { hasClerkPermission } from "../utils/clerkPermissions.js";

const key = STORAGE_KEYS.DEMO_SESSION;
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
  const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
  if (!raw) return null;
  let token, ctx;
  try {
    token =
      raw === DEMO_TEACHER_ID
        ? { id: "demo-user", revision: 1 }
        : JSON.parse(raw);
    ctx = JSON.parse(sessionStorage.getItem(contextKey) || "null");
  } catch {
    return null;
  }
  const user = db.users.find(
    (u) =>
      u.id === token.id &&
      u.status === "Active" &&
      u.revision === token.revision,
  );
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
  return {
    userId: user.id,
    role: user.role,
    profileId: user.profileId,
    ...context,
  };
}
export const homeFor = (session) =>
  session
    ? session.role === "admin" && session.actingRole
      ? session.actingRole === "clerk"
        ? "/clerk/dashboard"
        : "/" + session.actingRole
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
export function requireStudent(db, { allowPreview = false } = {}) {
  const actor = sessionFor(db);
  const isStudentUser =
    actor?.role === "student" &&
    db.students?.some((s) => s.id === actor.profileId && s.status !== "Archived");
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
      return sessionStorage.getItem(key) || localStorage.getItem(key)
        ? sessionFor(readDatabase())
        : null;
    } catch {
      return null;
    }
  },
  async login(identifier, password, remember = false, demo = false) {
    const db = readDatabase();
    const demoIdentity =
      demo === "clerk"
        ? DEMO_CLERK_IDENTITY
        : demo === "student"
          ? DEMO_STUDENT_IDENTITY
          : DEMO_TEACHER_IDENTITY;
    const useDemo = Boolean(demo);
    const id = (
      useDemo
        ? ["clerk", "student"].includes(demo)
          ? demoIdentity.loginId
          : demoIdentity.employeeId
        : identifier
    )
      .trim()
      .toLowerCase();
    const user = db.users.find(
      (u) =>
        u.loginId.toLowerCase() === id ||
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
          db.students?.some(
            (s) => s.id === u.profileId && s.admission?.toLowerCase() === id,
          )),
    );
    if (
      !user ||
      user.status !== "Active" ||
      (await verifier(
        useDemo ? demoIdentity.password : password,
        user.salt,
      )) !== user.verifier
    )
      throw Error("The login details do not match an active demo account.");
    sessionStorage.removeItem(contextKey);
    sessionStorage.removeItem(key);
    (remember ? localStorage : sessionStorage).setItem(
      key,
      JSON.stringify({ id: user.id, revision: user.revision }),
    );
    notify();
    return this.getSession();
  },
  logout() {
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
    if (newPassword.length < 8) throw Error("Use at least eight characters.");
    const token = await transaction(async (db) => {
      const actor = sessionFor(db);
      if (!actor || actor.actingTeacherId || actor.actingProfileId)
        throw Error("Sign in to your own account.");
      const u = db.users.find((x) => x.id === actor.userId);
      if ((await verifier(oldPassword, u.salt)) !== u.verifier)
        throw Error("The current password is incorrect.");
      u.salt = uid();
      u.verifier = await verifier(newPassword, u.salt);
      u.passwordChangeRequired = false;
      u.revision++;
      audit(db, actor, "Changed demo password", "users", u.id);
      return JSON.stringify({ id: u.id, revision: u.revision });
    });
    (sessionStorage.getItem(key) ? sessionStorage : localStorage).setItem(
      key,
      token,
    );
    notify();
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
