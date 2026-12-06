import crypto from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const denied = () =>
  new HttpsError("unauthenticated", "Invalid sign-in details.");
const text = (s) => String(s || "").trim();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function mobile(value) {
  if (!/^[+\d\s()-]+$/.test(text(value))) return "";
  return text(value)
    .replace(/\D/g, "")
    .replace(/^(?:91|0)([6-9]\d{9})$/, "$1");
}
export async function throttle(key, limit, duration) {
  const db = getFirestore(),
    ref = db.collection("authRateLimits").doc(hash(key));
  await db.runTransaction(async (tx) => {
    const row = (await tx.get(ref)).data();
    const fresh = row && row.until > Date.now();
    if (fresh && row.count >= limit)
      throw new HttpsError("resource-exhausted", "Try again later.");
    tx.set(ref, {
      count: fresh ? row.count + 1 : 1,
      until: fresh ? row.until : Date.now() + duration,
    });
  });
}
async function identityApi(action, body) {
  const emulator =
    process.env.FUNCTIONS_EMULATOR === "true" &&
    process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const key = emulator ? "demo-key" : process.env.FIREBASE_WEB_API_KEY;
  if (!key)
    throw new HttpsError(
      "failed-precondition",
      "Configure Firebase Authentication for the school.",
    );
  const origin = emulator
    ? "http://" + emulator + "/identitytoolkit.googleapis.com"
    : "https://identitytoolkit.googleapis.com";
  const res = await fetch(
    origin + "/v1/accounts:" + action + "?key=" + encodeURIComponent(key),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!res.ok) {
    if (res.status === 400 && action === "signInWithPassword") throw denied();
    throw new HttpsError(
      "unavailable",
      "Firebase Authentication could not complete the request.",
    );
  }
  return res.json();
}
async function loginUser(identifier) {
  const db = getFirestore(),
    id = text(identifier).toLowerCase();
  const phone = mobile(id);
  if (/^\d{7,15}$/.test(phone)) {
    const entry = (
      await db.collection("studentAuthDirectory").doc(phone).get()
    ).data();
    if (!entry?.uid) return null;
    return getAuth().getUser(entry.uid);
  }
  if (emailPattern.test(id)) return getAuth().getUserByEmail(id);
  if (!id) return null;
  const rows = await db
    .collection("users")
    .where("loginId", "==", id)
    .limit(2)
    .get();
  if (rows.size !== 1) return null;
  return getAuth().getUser(rows.docs[0].id);
}
export const schoolLogin = onCall(async (req) => {
  const { identifier, password } = req.data || {};
  await throttle("login-ip:" + req.rawRequest.ip, 60, 60000);
  await throttle("login-id:" + text(identifier).toLowerCase(), 15, 300000);
  let user;
  try {
    user = await loginUser(identifier);
  } catch (e) {
    if (e.code !== "auth/user-not-found") throw e;
  }
  if (
    !user?.email ||
    user.disabled ||
    typeof password !== "string" ||
    !password
  )
    throw denied();
  const result = await identityApi("signInWithPassword", {
    email: user.email,
    password,
    returnSecureToken: true,
  });
  if (result.localId !== user.uid) throw denied();
  const row = (
    await getFirestore().collection("users").doc(user.uid).get()
  ).data();
  if (row?.status !== "Active" || row.accountStatus === "Disabled")
    throw denied();
  return { token: await getAuth().createCustomToken(user.uid) };
});
export const recoverSchoolPassword = onCall(async (req) => {
  const id = text(req.data?.studentId);
  await throttle("recover-ip:" + req.rawRequest.ip, 20, 60000);
  await throttle("recover-id:" + id, 5, 900000);
  let user;
  try {
    user = await loginUser(mobile(id));
  } catch (e) {
    if (e.code !== "auth/user-not-found") throw e;
  }
  if (user?.emailVerified && !user.disabled)
    await identityApi("sendOobCode", {
      requestType: "PASSWORD_RESET",
      email: user.email,
    });
  return {
    ok: true,
    message:
      "If the account has a verified email address, check that inbox for a reset link.",
  };
});
export const changeSchoolPassword = onCall(async (req) => {
  if (!req.auth) throw denied();
  const auth = getAuth(),
    db = getFirestore(),
    ref = db.collection("users").doc(req.auth.uid);
  const user = await auth.getUser(req.auth.uid),
    row = (await ref.get()).data();
  const { currentPassword, newPassword } = req.data || {};
  if (row?.status !== "Active" || user.disabled) throw denied();
  if (
    typeof newPassword !== "string" ||
    newPassword.length < 12 ||
    newPassword === currentPassword ||
    !/[a-z]/i.test(newPassword) ||
    !/[\d\W]/.test(newPassword)
  )
    throw new HttpsError(
      "invalid-argument",
      "Choose a new password of at least 12 characters with letters and a number or symbol.",
    );
  await throttle("password:" + user.uid, 10, 300000);
  await identityApi("signInWithPassword", {
    email: user.email,
    password: currentPassword,
  });
  await auth.updateUser(user.uid, { password: newPassword });
  const batch = db.batch();
  batch.update(ref, {
    mustChangePassword: false,
    passwordChangeRequired: false,
    accountStatus: "Active",
    passwordChangedAt: FieldValue.serverTimestamp(),
  });
  if (row.role === "student")
    batch.update(db.collection("students").doc(row.profileId), {
      accountStatus: "Active",
    });
  await batch.commit();
  return { ok: true };
});

export const registerSchoolPerson = onCall(async (req) => {
  if (!req.auth) throw denied();
  const db = getFirestore(),
    auth = getAuth(),
    actorRef = db.collection("users").doc(req.auth.uid);
  const { role, input = {} } = req.data || {};
  const table = { student: "students", teacher: "teachers", clerk: "clerks" }[
    role
  ];
  if (!["student", "teacher", "clerk"].includes(role))
    throw new HttpsError("invalid-argument", "Choose a school role.");
  function authorize(actor) {
    if (
      actor?.status !== "Active" ||
      actor.accountStatus === "Disabled" ||
      !(
        actor.role === "admin" ||
        (role === "student" &&
          actor.role === "clerk" &&
          actor.permissions?.includes("students.create"))
      )
    )
      throw new HttpsError(
        "permission-denied",
        "Registration permission required.",
      );
  }
  authorize((await actorRef.get()).data());
  const email = text(input.email).toLowerCase(),
    name = text(input.name),
    phone = mobile(input.phone);
  const key = text(input.idempotencyKey);
  if (
    !key ||
    !name ||
    !emailPattern.test(email) ||
    email.endsWith(".internal") ||
    (role === "student" && (!/^\d{7,15}$/.test(phone) || !input.classId))
  )
    throw new HttpsError(
      "invalid-argument",
      "Enter a name, unique account email, and required student mobile and class.",
    );
  const opId = hash(req.auth.uid + "|" + key),
    job = db.collection("idempotencyRequests").doc(opId);
  const profileId = role + "-" + opId.slice(0, 24),
    uid = "erp-" + opId;
  const loginId =
    role === "student"
      ? phone
      : text(input.loginId || input.employeeId || email).toLowerCase();
  const dir =
    role === "student"
      ? db.collection("studentAuthDirectory").doc(phone)
      : db.collection("staffLoginDirectory").doc(hash(loginId));
  const signature = hash(
    JSON.stringify([
      role,
      email,
      loginId,
      name,
      input.classId,
      input.applicationId,
    ]),
  );
  const classRef = input.classId
    ? db.collection("classes").doc(input.classId)
    : null;
  const initial = await db.runTransaction(async (tx) => {
    const [j, d] = await tx.getAll(job, dir);
    if (j.exists && j.data().signature !== signature)
      throw new HttpsError(
        "already-exists",
        "Start a new registration for changed identity details.",
      );
    if (j.data()?.status === "Completed") return j.data().result;
    if (d.exists && d.data().uid !== uid)
      throw new HttpsError(
        "already-exists",
        "This login ID belongs to another account.",
      );
    if (classRef && !(await tx.get(classRef)).exists)
      throw new HttpsError("invalid-argument", "Choose an existing class.");
    if (!j.exists)
      tx.create(job, {
        uid,
        profileId,
        signature,
        status: "Pending",
        createdAt: FieldValue.serverTimestamp(),
      });
    tx.set(dir, { uid, profileId });
    return null;
  });
  if (initial)
    return { ...initial, alreadyProvisioned: true, temporaryPassword: null };
  const password = crypto.randomBytes(20).toString("base64url") + "8a!";
  let issued = false;
  try {
    await auth.createUser({
      uid,
      email,
      password,
      displayName: name,
      disabled: input.accountStatus === "Inactive",
    });
    issued = true;
  } catch (e) {
    if (
      e.code === "auth/email-already-exists" ||
      e.code === "auth/uid-already-exists"
    ) {
      const existing = await auth.getUser(uid).catch((err) => {
        if (err.code !== "auth/user-not-found") throw err;
        return null;
      });
      const existingByEmail =
        !existing && e.code === "auth/email-already-exists"
          ? await auth.getUserByEmail(email).catch(() => null)
          : null;
      const orphanSnap = existingByEmail
        ? await db.collection("users").doc(existingByEmail.uid).get()
        : null;
      if (existingByEmail && !orphanSnap?.exists) {
        await auth.deleteUser(existingByEmail.uid);
        await auth.createUser({
          uid,
          email,
          password,
          displayName: name,
          disabled: input.accountStatus === "Inactive",
        });
        issued = true;
      } else if (existing?.email !== email) {
        await db.runTransaction(async (tx) => {
          const pending = await tx.get(job);
          if (pending.data()?.status === "Pending") {
            tx.delete(dir);
            tx.delete(job);
          }
        });
        throw new HttpsError(
          "already-exists",
          role === "student"
            ? "An account with this mobile number already exists."
            : "Use a unique account email. A shared guardian address can be recorded separately.",
        );
      }
    } else
      throw new HttpsError(
        "unavailable",
        "Account creation is pending. Retry this registration.",
      );
  }
  const result = await db.runTransaction(async (tx) => {
    const [j, a] = await tx.getAll(job, actorRef);
    authorize(a.data());
    if (j.data().status === "Completed") return j.data().result;
    const cls = classRef ? (await tx.get(classRef)).data() : null;
    if (classRef && (!cls || cls.status === "Archived"))
      throw new HttpsError("failed-precondition", "Class is unavailable.");
    const appRef = input.applicationId
      ? db.collection("admissionApplications").doc(input.applicationId)
      : null;
    if (appRef && (await tx.get(appRef)).data()?.status !== "Approved")
      throw new HttpsError(
        "failed-precondition",
        "Admission requires approval.",
      );
    const stamp = new Date().toISOString(),
      sessionId = cls?.sessionId || "",
      sectionId = cls?.sectionId || "";
    const accountStatus =
      input.accountStatus === "Inactive"
        ? "Disabled"
        : role === "student"
          ? "Password Setup Pending"
          : "Active";
    const profile = {
      id: profileId,
      authUid: uid,
      name,
      email,
      phone: text(input.phone),
      status: "Active",
      createdBy: req.auth.uid,
      createdAt: stamp,
      accountStatus,
    };
    for (const k of [
      "dob",
      "gender",
      "bloodGroup",
      "fatherName",
      "motherName",
      "guardianName",
      "relationship",
      "guardianEmail",
      "guardianPhone",
      "address",
      "previousSchool",
      "admissionDate",
      "feeCategory",
      "transport",
      "designation",
      "department",
      "joined",
      "emergencyNotes",
      "emergencyContact",
      "qualifications",
      "responsibilities",
      "electiveIds",
    ])
      if (input[k] !== undefined) profile[k] = input[k];
    const docRef = db.collection(table).doc(profileId);
    const files = [...(Array.isArray(input.documents) ? input.documents : [])];
    if (input.photo) files.push({ url: input.photo });
    for (const f of files) {
      if (!/^asset:\/\/[A-Za-z0-9_-]+$/.test(f.url || ""))
        throw new HttpsError(
          "invalid-argument",
          "Choose a privately uploaded file.",
        );
      const fileRef = db.collection("schoolAssets").doc(f.url.slice(8)),
        asset = (await tx.get(fileRef)).data();
      if (
        asset?.uploadedBy !== req.auth.uid ||
        asset.kind !== "office" ||
        asset.status !== "Ready"
      )
        throw new HttpsError(
          "permission-denied",
          "Registration file is unavailable.",
        );
    }
    if (input.photo)
      Object.assign(profile, {
        photo: input.photo,
        photoId: input.photo.slice(8),
        photoProvider: "cloudinary",
      });
    profile.documents = files
      .filter((f) => f.url !== input.photo)
      .map((f) => ({
        id: f.url.slice(8),
        url: f.url,
        name: text(f.name),
        provider: "cloudinary",
      }));
    if (role === "student") {
      const cohort = await tx.get(
        db.collection("students").where("classId", "==", input.classId),
      );
      const peers = cohort.docs
        .map((d) => d.data())
        .filter((s) => s.status === "Active");
      const roll =
        Number(input.roll) ||
        Math.max(0, ...peers.map((s) => Number(s.roll) || 0)) + 1;
      if (
        !Number.isSafeInteger(roll) ||
        roll < 1 ||
        peers.some((s) => Number(s.roll) === roll) ||
        (cls.capacity > 0 && peers.length >= cls.capacity)
      )
        throw new HttpsError(
          "failed-precondition",
          "Check the roll number and section capacity.",
        );
      const admission =
        text(input.admission) || "ADM-" + opId.slice(0, 10).toUpperCase();
      if (
        !(
          await tx.get(
            db
              .collection("students")
              .where("admission", "==", admission)
              .limit(1),
          )
        ).empty
      )
        throw new HttpsError(
          "already-exists",
          "Admission number already exists.",
        );
      Object.assign(profile, {
        studentId: phone,
        classId: input.classId,
        sectionId,
        sessionId,
        academicSessionId: sessionId,
        roll,
        admission,
        provisioningStatus: "Provisioned",
      });
      tx.create(db.collection("studentEnrollments").doc(profileId), {
        id: profileId,
        studentId: profileId,
        classId: profile.classId,
        sectionId,
        sessionId,
        roll,
        status: "Active",
      });
      tx.create(db.collection("guardianRelationships").doc(profileId), {
        id: profileId,
        studentId: profileId,
        classId: profile.classId,
        guardianName:
          profile.guardianName ||
          profile.fatherName ||
          profile.motherName ||
          "",
        phone: profile.guardianPhone || phone,
        email: profile.guardianEmail || "",
        relationship: profile.relationship || "Guardian",
        isPrimary: true,
      });
    } else {
      profile.employeeId = text(input.employeeId) || loginId;
      if (role === "teacher" && cls)
        tx.create(db.collection("teacherAssignments").doc(profileId), {
          id: profileId,
          teacherId: profileId,
          classId: input.classId,
          sectionId,
          sessionId,
          subjectId: text(input.subjectId),
          classTeacher: !!input.classTeacher,
          status: "Active",
        });
    }
    if (input.photo && role === "student")
      tx.update(db.collection("schoolAssets").doc(profile.photoId), {
        kind: "student-photo",
        recordId: profileId,
      });
    tx.create(docRef, profile);
    tx.create(db.collection("users").doc(uid), {
      id: uid,
      uid,
      authUid: uid,
      role,
      profileId,
      name,
      loginId,
      studentId: profile.studentId || "",
      email,
      recoveryEmail: email,
      permissions: role === "student" ? [] : input.permissions || [],
      status: accountStatus === "Disabled" ? "Inactive" : "Active",
      accountStatus,
      mustChangePassword: role === "student",
      revision: 1,
    });
    if (appRef)
      tx.update(appRef, {
        status: "Converted",
        convertedStudentId: profileId,
        convertedAt: stamp,
      });
    const credentials = {
      profileId,
      userId: uid,
      authUid: uid,
      role,
      loginId,
      studentId: profile.studentId || "",
      studentName: name,
      admission: profile.admission || "",
      className: cls?.name || "",
      studentPortalUrl: "/student/login",
      accountStatus,
    };
    tx.update(job, { status: "Completed", result: credentials });
    tx.create(db.collection("auditLogs").doc(opId), {
      id: opId,
      actorId: req.auth.uid,
      entityId: profileId,
      entityType: table,
      action: "Registered " + role,
      timestamp: stamp,
    });
    return credentials;
  });
  return {
    ...result,
    temporaryPassword: issued ? password : null,
    alreadyProvisioned: !issued,
  };
});
