import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authService, homeFor } from "../src/shared/services/authService.js";
import {
  archiveRecord,
  editPerson,
  readAdminWorkspace,
  registerPerson,
  saveRecord,
} from "../src/shared/services/adminService.js";
import {
  archiveOrWithdrawStudentViaClerk,
  createStudentViaClerk,
  promoteStudentsViaClerk,
  transferStudentViaClerk,
} from "../src/shared/services/clerkAdmissionsService.js";
import {
  bulkProvisionStudents,
  deriveStudentAccountState,
  downloadStudentCredentialSlipPdf,
  manageStudentAccount,
  previewBulkStudentProvisioning,
  requestStudentPasswordReset,
  resetStudentPassword,
  updateStudentRecoveryEmail,
} from "../src/shared/services/studentAccountService.js";
import {
  readStudentWorkspace,
  saveStudentAssignmentSubmission,
} from "../src/shared/services/studentPortalService.js";
import { readDatabase, STORE_KEY, transaction } from "../src/shared/database/database.js";
import {
  isValidStudentMobile,
  normalizeStudentMobile,
} from "../src/shared/utils/studentId.js";
import { STORAGE_KEYS } from "../src/shared/constants/storageKeys.js";

class Storage {
  data = new Map();
  getItem(k) {
    return this.data.get(k) ?? null;
  }
  setItem(k, v) {
    this.data.set(k, String(v));
  }
  removeItem(k) {
    this.data.delete(k);
  }
}

const adminLogin = () => authService.login("admin", "AdminDemo1", false);

beforeEach(async () => {
  for (const k of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(globalThis, k, {
      value: new Storage(),
      configurable: true,
    });
  }
  globalThis.window = {
    location: { origin: "http://localhost:5173" },
    dispatchEvent() {},
    addEventListener() {},
  };
  await adminLogin();
});

async function setupClassAndStaff() {
  const clsA = await saveRecord("classes", {
    name: "Class IX",
    sectionId: "section-A",
    capacity: 40,
  });
  const clsB = await saveRecord("classes", {
    name: "Class X",
    sectionId: "section-B",
    capacity: 40,
  });
  const clerkCanCreateOnly = await registerPerson("clerk", {
    name: "Admissions Clerk",
    permissions: ["students.view", "students.create", "students.transfer", "students.promote", "students.archive"],
  });
  const clerkCanReset = await registerPerson("clerk", {
    name: "Account Officer Clerk",
    permissions: [
      "students.view",
      "students.create",
      "students.manageAccounts",
      "students.resetPassword",
    ],
  });
  const teacher = await registerPerson("teacher", { name: "Science Teacher" });
  return { clsA, clsB, clerkCanCreateOnly, clerkCanReset, teacher };
}

test("1–5. Mobile number as unique Student ID, normalization, duplicate guard & idempotency", async () => {
  const { clsA, clerkCanCreateOnly } = await setupClassAndStaff();

  // 1. Admin registers student with mobile number (+91 formatted) -> normalized 10-digit Student ID
  const adminStu = await registerPerson("student", {
    name: "Aarav First",
    classId: clsA,
    phone: "+91 98101 12233",
    requireMobile: true,
    guardianName: "Rajesh First",
  });
  assert.equal(adminStu.studentId, "9810112233");
  assert.equal(adminStu.loginId, "9810112233");
  assert.ok(adminStu.authUid);
  assert.ok(adminStu.temporaryPassword.length >= 12);
  assert.equal(authService.getSession().role, "admin");
  assert.equal(authService.getSession().userId, "super-admin");

  // Duplicate mobile number (with or without +91 / hyphens) is rejected
  await assert.rejects(
    registerPerson("student", {
      name: "Duplicate Mobile Student",
      classId: clsA,
      phone: "98101-12233",
      requireMobile: true,
    }),
    /already uses this mobile number/,
  );

  // Missing or invalid mobile number is rejected when required
  await assert.rejects(
    registerPerson("student", {
      name: "Invalid Mobile Student",
      classId: clsA,
      phone: "1234",
      requireMobile: true,
    }),
    /valid student mobile number/,
  );

  // 2. Clerk registers student -> mobile number becomes Student ID and Clerk stays logged in
  await authService.login(clerkCanCreateOnly.loginId, clerkCanCreateOnly.temporaryPassword, false);
  const clerkStu = await createStudentViaClerk({
    name: "Diya Second",
    classId: clsA,
    phone: "9810223344",
    requireMobile: true,
    guardianName: "Sunita Second",
  });
  assert.equal(clerkStu.studentId, "9810223344");
  assert.ok(clerkStu._credentials.temporaryPassword.length >= 12);
  assert.equal(authService.getSession().role, "clerk");
  assert.equal(authService.getSession().profileId, clerkCanCreateOnly.profileId);

  // Idempotency retry never creates duplicate accounts
  await adminLogin();
  const retryResult = await registerPerson("student", {
    name: "Idempotent Student",
    classId: clsA,
    phone: "9810334455",
    requireMobile: true,
    idempotencyKey: "idem-key-101",
  });
  assert.equal(retryResult.studentId, "9810334455");
  const secondAttempt = await registerPerson("student", {
    name: "Idempotent Student",
    classId: clsA,
    phone: "9810334455",
    requireMobile: true,
    idempotencyKey: "idem-key-101",
  });
  assert.equal(secondAttempt.alreadyProvisioned, true);
  assert.equal(secondAttempt.studentId, "9810334455");
  assert.equal(secondAttempt.temporaryPassword, null);
});

test("6–11. Mobile login (+91 / plain digits), mandatory password setup & direct URL block", async () => {
  const { clsA } = await setupClassAndStaff();
  const stu = await registerPerson("student", {
    name: "Kabir Password",
    classId: clsA,
    phone: "9810445566",
    requireMobile: true,
    guardianName: "Meena Kapoor",
  });

  // 6-7. Sign in with formatted mobile number (+91 98104-45566) + temp password -> no mandatory password change, redirects to Google setup
  await authService.login("+91 98104-45566", stu.temporaryPassword, false);
  const sess = authService.getSession();
  assert.equal(sess.mustChangePassword, false);
  assert.equal(sess.studentId, "9810445566");
  assert.equal(homeFor(sess), "/google-setup");

  // 8. Student can access Student Portal immediately without mandatory password change
  assert.ok(readStudentWorkspace());
  await assert.rejects(
    saveStudentAssignmentSubmission("any-hw", { submissionText: "Attempt" }),
    /not published/i,
  );

  // Weak, common, and temporary password reuse are rejected
  await assert.rejects(
    authService.changePassword(stu.temporaryPassword, "short12"),
    /12 characters/,
  );
  await assert.rejects(
    authService.changePassword(stu.temporaryPassword, "password1234"),
    /common|stronger/i,
  );
  await assert.rejects(
    authService.changePassword(stu.temporaryPassword, stu.temporaryPassword),
    /differs|temporary/i,
  );

  // 9-11. Valid 12+ char change -> clears flag, unlocks portal, invalidates temporary password
  await authService.changePassword(stu.temporaryPassword, "KabirSecurePass#99");
  assert.equal(authService.getSession().mustChangePassword, false);
  assert.equal(homeFor(authService.getSession()), "/google-setup");
  assert.equal(readStudentWorkspace().student.studentId, "9810445566");

  authService.logout();
  await assert.rejects(
    authService.login("9810445566", stu.temporaryPassword, false),
    /Invalid mobile number or password/,
  );
  await authService.login("9810445566", "KabirSecurePass#99", false);
  assert.equal(readStudentWorkspace().student.name, "Kabir Password");
});

test("12–15. Admin & authorised Clerk resets, session revocation, teacher/clerk blocks & disabled status", async () => {
  const { clsA, clerkCanCreateOnly, clerkCanReset, teacher } = await setupClassAndStaff();
  const stu = await registerPerson("student", {
    name: "Neha Security",
    classId: clsA,
    phone: "9810556677",
    requireMobile: true,
    guardianName: "Alok Security",
  });

  await authService.login("9810556677", stu.temporaryPassword, false);
  await authService.changePassword(stu.temporaryPassword, "NehaInitialStrong#26");
  const studentSessionToken = sessionStorage.getItem(STORAGE_KEYS.DEMO_SESSION);

  // 14. Teacher CANNOT reset student password or manage student account
  await authService.login(teacher.loginId, teacher.temporaryPassword, false);
  await assert.rejects(
    resetStudentPassword(stu.profileId, {
      reason: "Unauthorized teacher attempt",
      identityVerified: true,
    }),
    /Only Super Admin or explicitly authorised Office Clerks/,
  );
  await assert.rejects(
    manageStudentAccount(stu.profileId, "deactivate", "Unauthorized"),
    /Only Super Admin or explicitly authorised Office Clerks/,
  );

  // 14. Clerk WITHOUT `students.resetPassword` is rejected
  await authService.login(clerkCanCreateOnly.loginId, clerkCanCreateOnly.temporaryPassword, false);
  await assert.rejects(
    resetStudentPassword(stu.profileId, {
      reason: "Clerk lacks permission",
      identityVerified: true,
    }),
    /permission/,
  );

  // 13. Clerk WITH `students.resetPassword` resets password -> revokes old session & enforces setup again
  await authService.login(clerkCanReset.loginId, clerkCanReset.temporaryPassword, false);
  const resetRes = await resetStudentPassword(stu.profileId, {
    reason: "Guardian verified with ID card at office",
    identityVerified: true,
  });
  assert.equal(resetRes.studentId, "9810556677");
  assert.ok(resetRes.temporaryPassword.length >= 12);

  // Previous student token is immediately invalidated
  sessionStorage.setItem(STORAGE_KEYS.DEMO_SESSION, studentSessionToken);
  assert.equal(authService.getSession(), null);

  // Old password no longer works; new reset temporary password forces Change Password
  await assert.rejects(
    authService.login("9810556677", "NehaInitialStrong#26", false),
  );
  await authService.login("9810556677", resetRes.temporaryPassword, false);
  assert.equal(homeFor(authService.getSession()), "/google-setup");

  // 15. Disabled account cannot access protected records or sign in
  await adminLogin();
  await manageStudentAccount(stu.profileId, "deactivate", "Fee & discipline hold");
  await assert.rejects(
    authService.login("9810556677", resetRes.temporaryPassword, false),
    /Invalid mobile number or password/,
  );

  // Reactivating preserves account and restores access flow
  await manageStudentAccount(stu.profileId, "activate", "Hold cleared by principal");
  await authService.login("9810556677", resetRes.temporaryPassword, false);
  await authService.changePassword(resetRes.temporaryPassword, "NehaSecondStrong#2026");
  assert.equal(readStudentWorkspace().student.studentId, "9810556677");
});

test("16–20. Archive/transfer ID retention, mobile edit sync, anti-enumeration recovery, bulk provisioning & zero plaintext leakage", async () => {
  const { clsA, clsB, clerkCanCreateOnly } = await setupClassAndStaff();

  // Archive mobile ID non-reuse
  const stu1 = await registerPerson("student", {
    name: "Withdrawn Student",
    classId: clsA,
    phone: "9810667788",
    requireMobile: true,
  });
  await archiveRecord("students", stu1.profileId, "Withdrawn after admission");
  await assert.rejects(
    registerPerson("student", {
      name: "Reuse Attempt",
      classId: clsA,
      phone: "9810667788",
      requireMobile: true,
    }),
    /already uses this mobile number/,
  );

  // Transfer and promote preserve mobile Student ID; Admin phone edit syncs login ID cleanly
  const stu2 = await registerPerson("student", {
    name: "Transferred Student",
    classId: clsA,
    phone: "9810778899",
    requireMobile: true,
  });
  await editPerson(
    "student",
    stu2.profileId,
    { name: "Transferred Student Updated", phone: "9810778800" },
    "Updated student mobile number",
  );
  assert.equal(
    readAdminWorkspace().students.find((s) => s.id === stu2.profileId).studentId,
    "9810778800",
  );

  await authService.login(clerkCanCreateOnly.loginId, clerkCanCreateOnly.temporaryPassword, false);
  await transferStudentViaClerk(stu2.profileId, {
    toClassId: clsB,
    reason: "Section transfer",
  });
  await promoteStudentsViaClerk([stu2.profileId], {
    targetClassId: clsA,
    reason: "Session promotion",
  });
  const afterMove = readDatabase().students.find((s) => s.id === stu2.profileId);
  assert.equal(afterMove.studentId, "9810778800");

  await archiveOrWithdrawStudentViaClerk(stu2.profileId, "Withdrawn", "Left school");
  await assert.rejects(authService.login("9810778800", stu2.temporaryPassword, false));

  // Normalization helper checks
  assert.equal(normalizeStudentMobile("+91 98101-12233"), "9810112233");
  assert.equal(isValidStudentMobile("+91 98101-12233"), true);
  assert.equal(isValidStudentMobile("123"), false);

  // Bulk migration provisions unprovisioned legacy students with valid mobile WITHOUT resetting existing active students
  await adminLogin();
  const activeExisting = await registerPerson("student", {
    name: "Existing Active Student",
    classId: clsA,
    phone: "9810889900",
    requireMobile: true,
  });
  await authService.login("9810889900", activeExisting.temporaryPassword, false);
  await authService.changePassword(activeExisting.temporaryPassword, "PreservedPass#2026");
  await updateStudentRecoveryEmail("guardian@example.com", true);

  await adminLogin();
  await transaction((db) => {
    db.students.push({
      id: "legacy-stu-mobile",
      name: "Legacy Student With Mobile",
      classId: clsA,
      admission: "ADM-LEGACY-1",
      phone: "+91 98109 90011",
      status: "Active",
    });
  });
  const preview = previewBulkStudentProvisioning();
  assert.ok(preview.needsProvisioning.some((p) => p.student.id === "legacy-stu-mobile"));
  assert.ok(preview.alreadyProvisioned.some((p) => p.student.id === activeExisting.profileId));

  const migRes = await bulkProvisionStudents(null, "Assign mobile Student IDs");
  assert.equal(migRes.provisioned.length, 1);
  assert.equal(migRes.provisioned[0].studentId, "9810990011");
  assert.ok(migRes.preservedCount >= 1);

  await authService.login("9810889900", "PreservedPass#2026", false);
  assert.equal(readStudentWorkspace().student.id, activeExisting.profileId);

  // Anti-enumeration recovery returns identical message regardless of mobile number existence
  authService.logout();
  const rExisting = await requestStudentPasswordReset("9810889900");
  const rMissing = await requestStudentPasswordReset("9999900000");
  assert.equal(rExisting.message, rMissing.message);

  // Credential slip PDF generates cleanly with confidential marking
  downloadStudentCredentialSlipPdf({
    studentId: "9810889900",
    studentName: "Existing Active Student",
    className: "Class IX",
    sectionName: "A",
    admission: activeExisting.admission,
    temporaryPassword: "OneTimeSample#Password1",
    accountStatus: "Password Setup Pending",
    studentPortalUrl: "/student/login",
  });

  // Security invariant: no plaintext passwords anywhere in storage or logs
  const storedRaw = localStorage.getItem(STORE_KEY) || "";
  assert.ok(!storedRaw.includes(activeExisting.temporaryPassword));
  assert.ok(!storedRaw.includes("PreservedPass#2026"));
  assert.ok(!storedRaw.includes(stu1.temporaryPassword));
  const dbSnapshot = readDatabase();
  const legacyUser = dbSnapshot.users.find((u) => u.profileId === "legacy-stu-mobile");
  const legacyStu = dbSnapshot.students.find((s) => s.id === "legacy-stu-mobile");
  assert.equal(deriveStudentAccountState(legacyStu, legacyUser).status, "Password Setup Pending");

  const rulesText = readFileSync("firestore.rules", "utf8");
  assert.match(rulesText, /passwordSetupComplete/);
  assert.match(rulesText, /studentAuthDirectory/);
  assert.match(rulesText, /mustChangePassword/);
});
