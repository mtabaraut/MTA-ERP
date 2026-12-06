import test from "node:test";
import assert from "node:assert/strict";

function createStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}
globalThis.localStorage = createStorage();
globalThis.sessionStorage = createStorage();
globalThis.window = {
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => {},
  localStorage: globalThis.localStorage,
  sessionStorage: globalThis.sessionStorage,
};

const { authService, homeFor } = await import("../src/shared/services/authService.js");
const { registerPerson } = await import("../src/shared/services/adminService.js");
const { STORE_KEY } = await import("../src/shared/database/database.js");

test("Google Account Linking & Google Password Recovery lifecycle", async () => {
  localStorage.clear();
  sessionStorage.clear();

  // 1. Admin creates a teacher account -> googleLinked is false, no mandatory password change
  await authService.login("admin", "AdminDemo1", false);
  const teacher = await registerPerson("teacher", {
    name: "Priya Sharma",
    mobile: "9876500011",
    email: "priya.sharma@school.edu",
    employeeId: "EMP-901",
    department: "Science",
    designation: "TGT",
  });
  await authService.logout();

  // 2. Teacher logs in -> redirected to /google-setup on first login
  await authService.login(teacher.loginId, teacher.temporaryPassword, false);
  let session = authService.getSession();
  assert.equal(session.googleLinked, false);
  assert.equal(session.mustChangePassword, false);
  assert.equal(homeFor(session), "/google-setup");

  // 3. Teacher links Google account -> googleLinked becomes true, never shown /google-setup again
  await authService.linkGoogleAccount({ googleEmail: "priya.recovery@gmail.com" });
  session = authService.getSession();
  assert.equal(session.googleLinked, true);
  assert.equal(session.googleEmail, "priya.recovery@gmail.com");
  assert.equal(homeFor(session), "/teacher/dashboard");
  await authService.logout();

  // 4. Mismatched Google account is rejected during password recovery
  await assert.rejects(
    authService.verifyGoogleForRecovery({
      mobile: "9876500011",
      googleEmail: "wrong.person@gmail.com",
    }),
    /does not match/i,
  );

  // 5. Matching Google account verifies & resets password, revoking old sessions
  const verifyRes = await authService.verifyGoogleForRecovery({
    mobile: "9876500011",
    googleEmail: "priya.recovery@gmail.com",
  });
  assert.equal(verifyRes.verified, true);

  await authService.resetPasswordAfterGoogleRecovery({
    mobile: "9876500011",
    newPassword: "NewStrongPassword#2026",
  });

  // 6. Old password fails, new password succeeds, and plaintext password is never stored
  await assert.rejects(
    authService.login(teacher.loginId, teacher.temporaryPassword, false),
  );
  await authService.login(teacher.loginId, "NewStrongPassword#2026", false);
  assert.equal(homeFor(authService.getSession()), "/teacher/dashboard");
  assert.ok(!localStorage.getItem(STORE_KEY).includes("NewStrongPassword#2026"));
});
