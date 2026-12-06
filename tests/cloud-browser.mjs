import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { chromium } from "playwright-core";

const projectId = "demo-mta-audit",
  base = "http://127.0.0.1:5188";
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
const require = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
const { initializeApp } = require("firebase-admin/app"),
  { getAuth } = require("firebase-admin/auth"),
  { getFirestore } = require("firebase-admin/firestore");
const app = initializeApp({ projectId }),
  db = getFirestore(app),
  auth = getAuth(app);
const run = randomUUID().slice(0, 8),
  name = "Synthetic Learner " + run,
  phone = "98" + String(Date.now()).slice(-8),
  email = run + "@example.test";
const password = randomBytes(16).toString("hex") + "Aa!",
  sections = "sec-" + run,
  group = "group-" + run,
  session = "cloud-test-session";
const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(mac) ? mac : undefined),
});
const newPage = async () => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  return p;
};
const admin = await newPage(),
  clerk = await newPage(),
  student = await newPage();
async function staff(role, permissions = []) {
  const email = run + role + "@example.test",
    user = await auth.createUser({ email, password });
  const profileId = run + "-" + role;
  await db
    .collection("users")
    .doc(user.uid)
    .set({
      id: user.uid,
      email,
      profileId,
      role,
      status: "Active",
      loginId: email,
      permissions,
    });
  if (role !== "admin")
    await db
      .collection(role === "clerk" ? "clerks" : "teachers")
      .doc(profileId)
      .set({ id: profileId, name: "Synthetic " + role, status: "Active" });
  return email;
}
async function login(p, role, id, pw) {
  await p.goto(base + "/" + role + "/login");
  await p.getByRole("textbox").first().fill(id);
  await p.getByPlaceholder("Enter your password").fill(pw);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL((url) => !url.pathname.endsWith("/login"));
}
try {
  await Promise.all([
    db
      .collection("academicSessions")
      .doc(session)
      .set({ id: session, name: session, status: "Active" }),
    db.collection("sections").doc(sections).set({ id: sections, name: "A" }),
    db
      .collection("classes")
      .doc(group)
      .set({
        id: group,
        name: "Class " + run,
        sectionId: sections,
        sessionId: session,
        status: "Active",
      }),
    db
      .collection("workspaces")
      .doc("school-erp-v2")
      .set({
        schema: 2,
        sessionId: session,
        settings: { schoolName: "Synthetic school" },
      }),
  ]);
  await login(admin, "admin", await staff("admin"), password);
  await login(
    clerk,
    "clerk",
    await staff("clerk", [
      "students.view",
      "fees.collect",
      "fees.view",
      "attendance.view",
    ]),
    password,
  );
  await clerk.goto(base + "/clerk/students");
  await clerk
    .getByLabel("Academic session", { exact: true })
    .selectOption(session);
  await admin.goto(base + "/admin/students/create");
  const dlg = admin.getByRole("dialog"),
    next = () => dlg.locator("button[type=submit]").click();
  await dlg.getByLabel("Full name", { exact: true }).fill(name);
  await next();
  await dlg.getByLabel(/Student mobile number/).fill(phone);
  await dlg.getByLabel("Student account and recovery email").fill(email);
  await next();
  await dlg
    .getByLabel("Academic session", { exact: true })
    .selectOption(session);
  await dlg
    .getByLabel("Class and section", { exact: true })
    .selectOption(group);
  await next();
  await next();
  await next();
  await next();
  await clerk.getByText(name, { exact: true }).first().waitFor();
  const account = await auth.getUserByEmail(email);
  const user = (await db.collection("users").doc(account.uid).get()).data();
  const profile = (
    await db.collection("students").doc(user.profileId).get()
  ).data();
  assert.equal(profile.authUid, account.uid);
  assert.equal(profile.studentId, phone);
  assert.equal(
    (await db.collection("studentEnrollments").doc(profile.id).get()).data()
      .classId,
    group,
  );
  assert.equal(
    (await db.collection("guardianRelationships").doc(profile.id).get()).exists,
    true,
  );
  console.log(
    "Verified Admin registration, Firebase UID, profile, guardian, enrolment and independent Clerk directory.",
  );
  const slip = admin.getByRole("dialog");
  const temp = await slip.locator("code").allTextContents();
  let temporary = temp.find((v) => v.endsWith("8a!"));
  if (!temporary)
    temporary = (await slip.innerText()).match(/[A-Za-z0-9_-]{27}8a!/)?.[0];
  assert.ok(temporary, "Registration slip must provide the issued password.");
  await login(student, "student", phone, temporary);
  await student.waitForURL("**/student/change-password");
  const nextPassword = randomBytes(14).toString("hex") + "Aa!";
  await student.locator("input[type=password]").nth(0).fill(temporary);
  await student.locator("input[type=password]").nth(1).fill(nextPassword);
  await student.locator("input[type=password]").nth(2).fill(nextPassword);
  await student.locator("button[type=submit]").click();
  await student.waitForURL("**/student/dashboard");
  await student.context().close();
  const fresh = await newPage();
  await login(fresh, "student", phone, nextPassword);
  await fresh.waitForURL("**/student/dashboard");
  await fresh.goto(base + "/student/profile");
  await fresh.getByText(name, { exact: true }).first().waitFor();
  const deniedLogin = await fetch(
    base.replace("5188", "5001") + "/" + projectId + "/us-central1/schoolLogin",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: { identifier: phone, password: temporary },
      }),
    },
  );
  assert.equal(deniedLogin.status, 401);
  console.log(
    "Verified fresh-browser login, first-login password change, student profile and rejection of previous password.",
  );
  await clerk.evaluate(async (id) => {
    const { collectStudentFee } =
      await import("/src/shared/services/clerkFeeService.js");
    const args = {
      amountPaise: 25000,
      mode: "Cash",
      allowAdvance: true,
      idempotencyKey: crypto.randomUUID(),
    };
    await collectStudentFee(id, args);
    await collectStudentFee(id, args);
  }, profile.id);
  assert.equal(
    (
      await db
        .collection("feePayments")
        .where("studentId", "==", profile.id)
        .get()
    ).size,
    1,
  );
  await fresh.waitForFunction(
    async (id) =>
      (await import("/src/shared/database/database.js"))
        .readDatabase()
        .feeReceipts.some((r) => r.studentId === id),
    profile.id,
  );
  console.log(
    "Verified repeated Clerk payment, one Firestore payment and live receipt in independent student session.",
  );
  const teacherEmail = await staff("teacher", [
      "Student attendance",
      "Homework",
    ]),
    teacherId = run + "-teacher";
  await db
    .collection("subjects")
    .doc(group)
    .set({ name: "English", id: group });
  await db
    .collection("teacherAssignments")
    .doc(group)
    .set({
      id: group,
      classId: group,
      teacherId,
      subjectId: group,
      sessionId: session,
      status: "Active",
    });
  const teacher = await newPage();
  await login(teacher, "teacher", teacherEmail, password);
  await teacher.waitForFunction(
    async (id) =>
      (await import("/src/shared/database/database.js"))
        .readDatabase()
        .students.some((s) => s.id === id),
    profile.id,
  );
  await teacher.evaluate(
    async ({ id, group }) => {
      await (
        await import("/src/teacher-portal/services/attendanceService.js")
      ).attendanceService.save(
        group,
        new Date().toISOString().slice(0, 10),
        { [id]: "Present" },
        true,
      );
    },
    { id: profile.id, group },
  );
  await fresh.waitForFunction(
    async (id) =>
      (await import("/src/shared/database/database.js"))
        .readDatabase()
        .attendance.some((r) => r.marks[id] === "Present"),
    profile.id,
  );
  console.log(
    "Verified teacher roster, submitted attendance and private student attendance projection.",
  );
  await auth.updateUser(account.uid, { emailVerified: true });
  const call = (name, data) =>
    fetch("http://127.0.0.1:5001/" + projectId + "/us-central1/" + name, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data }),
    });
  assert.equal(
    (await call("recoverSchoolPassword", { studentId: phone })).status,
    200,
  );
  const messages = await (
    await fetch(
      "http://127.0.0.1:9099/emulator/v1/projects/" + projectId + "/oobCodes",
    )
  ).json();
  const code = messages.oobCodes.find(
    (m) => m.email === email && m.requestType === "PASSWORD_RESET",
  )?.oobCode;
  assert.ok(code);
  const resetPassword = randomBytes(16).toString("hex") + "Ab!";
  const reset = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-key",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oobCode: code, newPassword: resetPassword }),
    },
  );
  assert.ok(reset.ok);
  assert.equal(
    (await call("schoolLogin", { identifier: phone, password: nextPassword }))
      .status,
    401,
  );
  assert.equal(
    (await call("schoolLogin", { identifier: phone, password: resetPassword }))
      .status,
    200,
  );
  console.log(
    "Verified reset action code in Auth emulator mailbox and replacement of the prior password.",
  );
  const outcomes = await fresh.evaluate(async () => {
    const { getFirebaseAuth } = await import("/src/config/firebase/index.js");
    const user = getFirebaseAuth().currentUser;
    const token = await user.getIdToken();
    const root =
      "http://127.0.0.1:8080/v1/projects/demo-mta-audit/databases/(default)/documents/";
    const options = {
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
    };
    const codes = [];
    for (const path of [
      "students/unrelated",
      "studentAuthDirectory/123",
      "authRateLimits/123",
    ])
      codes.push((await fetch(root + path, options)).status);
    for (const path of [
      "users/" + user.uid,
      "feePayments/forbidden",
      "studentMarks/forbidden",
    ])
      codes.push(
        (
          await fetch(root + path, {
            ...options,
            method: "PATCH",
            body: JSON.stringify({
              fields: { role: { stringValue: "admin" } },
            }),
          })
        ).status,
      );
    return codes;
  });
  assert.deepEqual(outcomes, Array(6).fill(403));
  console.log(
    "Verified Firestore denial of unrelated student, private directory, rate limits, role, fee and marks writes.",
  );
} finally {
  await browser.close();
}
