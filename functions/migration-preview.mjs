// Read-only reconciliation. Run with an authorised read-only Firebase service identity.
import { readFile } from "node:fs/promises";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const [projectId, backupFile] = process.argv.slice(2);
if (!projectId || !backupFile)
  throw Error(
    "Usage: node functions/migration-preview.mjs PROJECT_ID PRIVATE_WORKSPACE_EXPORT.json",
  );
const local = JSON.parse(await readFile(backupFile, "utf8"));
if (!Array.isArray(local.students))
  throw Error("Expected an ERP workspace export.");
initializeApp({ projectId, credential: applicationDefault() });
const db = getFirestore(),
  remote = await db.collection("students").get();
const students = new Map(remote.docs.map((d) => [d.id, d.data()]));
const profiles = new Set(local.students.map((s) => s.id));
const [classes, sections, users] = await Promise.all(
  ["classes", "sections", "users"].map((k) => db.collection(k).get()),
);
const ids = (snap) => new Set(snap.docs.map((d) => d.id));
const classIds = ids(classes),
  sectionIds = ids(sections),
  accounts = new Map();
let token;
do {
  const page = await getAuth().listUsers(1000, token);
  for (const u of page.users) accounts.set(u.uid, u);
  token = page.pageToken;
} while (token);
const linked = new Set(),
  count = new Map();
const report = {
  projectId,
  localOnly: local.students.filter((s) => !students.has(s.id)).length,
  remoteOnly: [...students.keys()].filter((id) => !profiles.has(id)).length,
  missingAuth: 0,
  missingRole: 0,
  missingClass: 0,
  missingSection: 0,
  deviceOnlyPhotos: 0,
  duplicateMobiles: 0,
  unlinkedStudentAccounts: 0,
};
const roles = new Map(users.docs.map((d) => [d.id, d.data()]));
for (const [id, s] of students) {
  if (!s.authUid || !accounts.has(s.authUid)) report.missingAuth++;
  if (roles.get(s.authUid)?.profileId !== id) report.missingRole++;
  linked.add(s.authUid);
  if (!classIds.has(s.classId)) report.missingClass++;
  if (s.sectionId && !sectionIds.has(s.sectionId)) report.missingSection++;
  if (/^(blob|idb|data):/.test(s.photo || "")) report.deviceOnlyPhotos++;
  const mobile = String(s.studentId || s.phone || "")
    .replace(/\D/g, "")
    .replace(/^91(?=\d{10}$)/, "");
  if (mobile) count.set(mobile, (count.get(mobile) || 0) + 1);
}
report.duplicateMobiles = [...count.values()].filter((n) => n > 1).length;
for (const [uid, u] of accounts)
  if (
    (roles.get(uid)?.role === "student" ||
      u.customClaims?.role === "student") &&
    !linked.has(uid)
  )
    report.unlinkedStudentAccounts++;
console.log(JSON.stringify(report, null, 2));
