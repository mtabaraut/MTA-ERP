import {
  readDatabase,
  transaction,
  audit,
  uid,
  STORE_KEY,
} from "../database/database.js";
import { STORAGE_KEYS } from "../constants/storageKeys.js";
import {
  DEMO_TEACHER_ID,
  DEMO_TEACHER_IDENTITY,
} from "../constants/demoAuth.js";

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
    ? ["admin", "teacher"].includes(session.role)
      ? "/" + session.role + "/dashboard"
      : "/" + session.role
    : "/teacher/login";
export function requireAdmin(db) {
  const actor = sessionFor(db);
  if (actor?.role !== "admin" || actor.actingTeacherId || actor.actingProfileId)
    throw Error("Sign in to the Super Admin workspace to make this change.");
  return actor;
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
    const db = readDatabase(),
      id = (demo ? DEMO_TEACHER_IDENTITY.employeeId : identifier)
        .trim()
        .toLowerCase();
    const user = db.users.find(
      (u) =>
        u.loginId.toLowerCase() === id ||
        (u.role === "teacher" &&
          db.teachers
            .find((t) => t.id === u.profileId)
            ?.email?.toLowerCase() === id),
    );
    if (
      !user ||
      user.status !== "Active" ||
      (await verifier(
        demo ? DEMO_TEACHER_IDENTITY.password : password,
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
