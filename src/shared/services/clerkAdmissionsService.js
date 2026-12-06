import { callBackend, isFirebaseConfigured } from "../../config/firebase/index.js";
import { audit, readDatabase, transaction, uid } from "../database/database.js";
import { requireClerk, verifier, provisionFirebaseAuthUser } from "./authService.js";
import { readEnv } from "../utils/env.js";
import {
  isValidStudentMobile,
  normalizeStudentMobile,
  studentIdToAuthEmail,
} from "../utils/studentId.js";
import { generateTemporaryPassword } from "../utils/passwordPolicy.js";
import { today } from "../utils/dates.js";

const stamp = () => new Date().toISOString();

function check(ok, message) {
  if (!ok) throw Error(message);
}

function nextAdmissionNumber(db) {
  const existing = (db.students || []).reduce((acc, s) => {
    const num = Number(String(s.admission || "").replace(/\D/g, ""));
    return Number.isFinite(num) ? Math.max(acc, num) : acc;
  }, 100);
  return `ADM-${existing + 1}`;
}

function assignStudentRollAndEnrolment(db, stu, classId, explicitRoll) {
  const cls = db.classes.find((c) => c.id === classId && c.status !== "Archived");
  check(cls, "Select a valid active class and section.");
  const peers = db.students.filter(
    (s) => s.id !== stu.id && s.classId === cls.id && s.status !== "Archived",
  );
  const roll =
    Number(explicitRoll) ||
    peers.reduce((m, s) => Math.max(m, Number(s.roll) || 0), 0) + 1;
  check(
    !peers.some((s) => Number(s.roll) === Number(roll)),
    "This roll number is already assigned in the selected class.",
  );
  stu.classId = cls.id;
  stu.sessionId = cls.sessionId;
  stu.roll = roll;
  db.studentEnrollments.unshift({
    id: `enrol-${stu.id}-${uid().slice(0, 6)}`,
    studentId: stu.id,
    classId: cls.id,
    sessionId: cls.sessionId,
    roll,
    status: stu.status || "Active",
    recordedAt: today(),
  });
  return cls;
}

function applyDefaultFeePlanForStudent(db, stu) {
  const structure = (db.feeStructures || []).find(
    (f) => f.classId === stu.classId && f.sessionId === stu.sessionId && f.status === "Active",
  );
  if (!structure) return;
  const assessId = `fasm-${stu.id}-${uid().slice(0, 6)}`;
  db.studentFeeAssessments.push({
    id: assessId,
    studentId: stu.id,
    classId: stu.classId,
    sessionId: stu.sessionId,
    structureId: structure.id,
    structureVersion: structure.version || 1,
    title: structure.name,
    categoryId: "fcat-tuition",
    amountPaise: structure.totalPaise,
    items: structuredClone(structure.items || []),
    status: "Active",
    createdAt: stamp(),
  });
  let allocated = 0;
  const sched = structure.instalmentSchedule || [];
  sched.forEach((part, idx) => {
    const isLast = idx === sched.length - 1;
    const partPaise = isLast
      ? structure.totalPaise - allocated
      : Math.round((structure.totalPaise * Number(part.sharePct || 0)) / 100);
    allocated += partPaise;
    db.feeInstalments.push({
      id: `finst-${stu.id}-${uid().slice(0, 6)}`,
      assessmentId: assessId,
      studentId: stu.id,
      classId: stu.classId,
      sessionId: stu.sessionId,
      code: part.code,
      label: part.label,
      dueDate: today(),
      amountPaise: partPaise,
      lateFeePaise: 0,
      status: "Pending",
    });
  });
}

async function createStudentInternal(db, actor, input) {
  const name = String(input.name || "").trim();
  check(name, "Enter the student's full name.");
  check(input.classId, "Choose a class and section.");

  db.idempotencyRequests ??= [];
  if (input.idempotencyKey) {
    const existingReq = db.idempotencyRequests.find(
      (r) => r.key === `clerk_stu_${input.idempotencyKey}`,
    );
    if (existingReq) {
      const existingStu = db.students.find((s) => s.id === existingReq.studentDocId);
      if (existingStu) {
        return {
          student: existingStu,
          credentials: {
            ...existingReq.result,
            temporaryPassword: null,
            alreadyProvisioned: true,
          },
        };
      }
    }
  }

  const admission = String(input.admission || "").trim() || nextAdmissionNumber(db);
  check(
    !db.students.some(
      (s) => String(s.admission || "").toLowerCase() === admission.toLowerCase(),
    ),
    "Another student already has this admission number.",
  );

  const rawPhone = String(input.phone || input.mobile || input.studentId || "").trim();
  const normalizedMobile = normalizeStudentMobile(rawPhone);
  if (input.requireMobile || rawPhone) {
    check(
      isValidStudentMobile(normalizedMobile),
      "Enter a valid student mobile number (this is used as their unique Student ID).",
    );
    check(
      !db.students.some(
        (s) => normalizeStudentMobile(s.studentId || s.phone) === normalizedMobile,
      ) &&
        !db.users.some(
          (u) =>
            u.role === "student" &&
            normalizeStudentMobile(u.studentId || u.loginId) === normalizedMobile,
        ),
      "Another student already uses this mobile number as their Student ID.",
    );
  }

  const admissionDate = input.admissionDate || today();
  const authUid = input.authUid || `fb-stu-${uid().slice(0, 12)}`;
  const isInactive = input.accountStatus === "Inactive";
  const accountStatus = isInactive ? "Disabled" : "Active";

  const student = {
    id: `stu-${uid().slice(0, 8)}`,
    studentId: normalizedMobile || "",
    authUid,
    provisioningStatus: "Provisioned",
    accountStatus,
    name,
    admission,
    admissionDate,
    dob: input.dob || "",
    gender: input.gender || "",
    bloodGroup: input.bloodGroup || "",
    fatherName: String(input.fatherName || "").trim(),
    motherName: String(input.motherName || "").trim(),
    guardianName:
      String(input.guardianName || input.fatherName || input.motherName || "").trim(),
    relationship: input.relationship || "Guardian",
    phone: rawPhone || normalizedMobile || "",
    email: String(input.email || "").trim(),
    address: String(input.address || "").trim(),
    previousSchool: String(input.previousSchool || "").trim(),
    transport: String(input.transport || "").trim(),
    feeCategory: String(input.feeCategory || "Regular").trim(),
    emergencyNotes: String(input.emergencyNotes || "").trim(),
    house: String(input.house || "").trim(),
    photo: input.photo || "/crest.svg",
    status: "Active",
    createdAt: stamp(),
    createdBy: actor.userId,
    registeredByClerkId: actor.clerkProfileId,
  };

  assignStudentRollAndEnrolment(db, student, input.classId, input.roll);
  db.students.unshift(student);

  if (student.guardianName || student.phone) {
    db.guardianRelationships.unshift({
      id: `grd-${uid().slice(0, 8)}`,
      studentId: student.id,
      classId: student.classId,
      guardianName: student.guardianName || "Guardian",
      relationship: student.relationship || "Guardian",
      phone: student.phone || "",
      email: student.email || "",
      address: student.address || "",
      isPrimary: true,
      channelLabel: "School Parent Channel",
    });
  }

  const loginId = student.studentId || student.admission;
  const salt = uid();
  const tempPw = input.temporaryPassword || generateTemporaryPassword(14);
  const userId = input.authUid || uid();
  db.users.push({
    id: userId,
    uid: authUid,
    authUid,
    authEmail: input.authEmail || "",
    profileId: student.id,
    studentId: student.studentId,
    name: student.name,
    loginId,
    loginMobile: student.studentId || "",
    role: "student",
    status: isInactive ? "Inactive" : "Active",
    accountStatus,
    permissions: [],
    createdAt: stamp(),
    revision: 1,
    mustChangePassword: false,
    passwordChangeRequired: false,
    googleLinked: false,
    googleEmail: "",
    googleLinkedAt: null,
    passwordChangedAt: null,
    lastLoginAt: null,
    recoveryEmail: student.email || "",
    recoveryEmailVerified: false,
    salt,
    verifier: await verifier(tempPw, salt),
  });

  if (input.assignFeeStructure !== false) {
    applyDefaultFeePlanForStudent(db, student);
  }

  const cls = db.classes.find((c) => c.id === student.classId);
  const sec = cls ? db.sections.find((s) => s.id === cls.sectionId) : null;
  const credentials = {
    profileId: student.id,
    userId,
    authUid,
    studentId: student.studentId,
    admission: student.admission,
    loginId,
    studentName: student.name,
    className: cls?.name || "—",
    sectionName: sec?.name || "",
    photo: student.photo || "",
    temporaryPassword: tempPw,
    accountStatus,
    studentPortalUrl: "/student/login",
    role: "student",
  };

  if (input.idempotencyKey) {
    const safeSnapshot = { ...credentials };
    delete safeSnapshot.temporaryPassword;
    db.idempotencyRequests.push({
      id: uid(),
      key: `clerk_stu_${input.idempotencyKey}`,
      studentDocId: student.id,
      result: safeSnapshot,
      createdAt: stamp(),
    });
  }

  audit(db, actor, "Registered student (Clerk)", "students", student.id, null, {
    id: student.id,
    studentId: student.studentId,
    name: student.name,
    classId: student.classId,
    roll: student.roll,
  });
  return { student, credentials };
}

export async function createStudentViaClerk(input) {
  if (isFirebaseConfigured() && readEnv("VITE_FIREBASE_USE_FUNCTIONS") === "true") {
    requireClerk(readDatabase(), "students.create");
    const credentials = await callBackend("registerSchoolPerson", {
      role: "student",
      input: { ...input, idempotencyKey: input.idempotencyKey || crypto.randomUUID() },
    });
    return {
      id: credentials.profileId,
      name: credentials.studentName,
      studentId: credentials.studentId,
      admission: credentials.admission,
      _credentials: credentials,
    };
  }
  const nextInput = { ...input };
  if (isFirebaseConfigured()) {
    const preDb = readDatabase();
    requireClerk(preDb, "students.create");
    const normalizedMobile = normalizeStudentMobile(
      nextInput.phone || nextInput.mobile || nextInput.studentId || "",
    );
    check(
      isValidStudentMobile(normalizedMobile),
      "Enter a valid student mobile number (this is used as their unique Student ID).",
    );
    const tempPw = nextInput.temporaryPassword || generateTemporaryPassword(14);
    const createdAuth = await provisionFirebaseAuthUser({
      email: studentIdToAuthEmail(normalizedMobile),
      password: tempPw,
      displayName: nextInput.name || normalizedMobile,
    });
    nextInput.authUid = createdAuth.uid;
    nextInput.authEmail = createdAuth.email;
    nextInput.temporaryPassword = tempPw;
  }
  const { student, credentials } = await transaction(async (db) => {
    const actor = requireClerk(db, "students.create");
    return createStudentInternal(db, actor, nextInput);
  });
  return { ...student, _credentials: credentials };
}

export async function updateStudentViaClerk(studentId, input, reason = "Updated student profile") {
  return transaction((db) => {
    const actor = requireClerk(db, "students.edit");
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student record not found.");
    const before = structuredClone(stu);

    if (input.admission && input.admission !== stu.admission) {
      check(
        !db.students.some(
          (s) =>
            s.id !== stu.id &&
            String(s.admission || "").toLowerCase() ===
              String(input.admission).trim().toLowerCase(),
        ),
        "Another student already uses this admission number.",
      );
      stu.admission = String(input.admission).trim();
    }

    const editable = [
      "name",
      "dob",
      "gender",
      "bloodGroup",
      "fatherName",
      "motherName",
      "guardianName",
      "relationship",
      "phone",
      "email",
      "address",
      "previousSchool",
      "transport",
      "feeCategory",
      "emergencyNotes",
      "house",
      "photo",
    ];
    for (const k of editable) {
      if (input[k] !== undefined) stu[k] = typeof input[k] === "string" ? input[k].trim() : input[k];
    }
    if (input.phone !== undefined && String(input.phone).trim()) {
      const nextMobile = normalizeStudentMobile(input.phone);
      check(
        isValidStudentMobile(nextMobile),
        "Enter a valid student mobile number (unique Student ID).",
      );
      check(
        !db.students.some(
          (s) =>
            s.id !== stu.id &&
            normalizeStudentMobile(s.studentId || s.phone) === nextMobile,
        ) &&
          !db.users.some(
            (u) =>
              u.profileId !== stu.id &&
              u.role === "student" &&
              normalizeStudentMobile(u.studentId || u.loginId) === nextMobile,
          ),
        "Another student already uses this mobile number.",
      );
      stu.studentId = nextMobile;
      const linkedUser = db.users.find(
        (u) => u.profileId === stu.id && u.role === "student",
      );
      if (linkedUser) {
        linkedUser.studentId = nextMobile;
        linkedUser.loginId = nextMobile;
      }
    }
    check(stu.name, "Student name cannot be blank.");

    if (input.roll !== undefined && Number(input.roll) !== Number(stu.roll)) {
      const nextRoll = Number(input.roll);
      check(nextRoll > 0, "Enter a valid roll number.");
      check(
        !db.students.some(
          (s) =>
            s.id !== stu.id &&
            s.classId === stu.classId &&
            s.status !== "Archived" &&
            Number(s.roll) === nextRoll,
        ),
        "Roll number already in use in this class.",
      );
      stu.roll = nextRoll;
    }

    // Keep linked guardian record synchronized
    if (input.phone !== undefined || input.guardianName !== undefined || input.relationship !== undefined) {
      const primary = db.guardianRelationships.find(
        (g) => g.studentId === stu.id && g.isPrimary,
      );
      if (primary) {
        if (input.guardianName !== undefined) primary.guardianName = stu.guardianName;
        if (input.relationship !== undefined) primary.relationship = stu.relationship;
        if (input.phone !== undefined) primary.phone = stu.phone;
        if (input.email !== undefined) primary.email = stu.email;
      }
    }

    audit(db, actor, "Edited student profile", "students", stu.id, before, stu, reason);
    return stu;
  });
}

export async function updateGuardianViaClerk(studentId, input, reason = "Updated guardian contact") {
  return transaction((db) => {
    const actor = requireClerk(db, "guardians.edit");
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student record not found.");
    const before = structuredClone(stu);

    const guardianName = String(input.guardianName || "").trim();
    const relationship = String(input.relationship || "Guardian").trim();
    const phone = String(input.phone || "").trim();
    check(guardianName, "Enter the parent or guardian name.");

    let primary = db.guardianRelationships.find(
      (g) => g.studentId === stu.id && (input.guardianId ? g.id === input.guardianId : g.isPrimary),
    );
    if (primary) {
      Object.assign(primary, {
        guardianName,
        relationship,
        phone,
        email: String(input.email || primary.email || "").trim(),
        address: String(input.address || primary.address || "").trim(),
        classId: stu.classId,
      });
    } else {
      primary = {
        id: `grd-${uid().slice(0, 8)}`,
        studentId: stu.id,
        classId: stu.classId,
        guardianName,
        relationship,
        phone,
        email: String(input.email || "").trim(),
        address: String(input.address || "").trim(),
        isPrimary: true,
        channelLabel: "School Parent Channel",
      };
      db.guardianRelationships.unshift(primary);
    }

    if (primary.isPrimary) {
      stu.guardianName = guardianName;
      stu.relationship = relationship;
      stu.phone = phone;
      if (input.email !== undefined) stu.email = String(input.email).trim();
    }

    audit(db, actor, "Updated guardian details", "students", stu.id, before, stu, reason);
    return primary;
  });
}

export async function transferStudentViaClerk(studentId, { toClassId, roll, reason }) {
  return transaction((db) => {
    const actor = requireClerk(db, "students.transfer");
    check(toClassId, "Choose the target class and section.");
    check(reason?.trim(), "Enter a reason for the class/section transfer.");
    const stu = db.students.find((s) => s.id === studentId && s.status !== "Archived");
    check(stu, "Active student not found.");
    check(stu.classId !== toClassId, "Student is already enrolled in that class/section.");
    const before = structuredClone(stu);
    const prevEnroll = db.studentEnrollments.find(
      (e) => e.studentId === stu.id && e.classId === before.classId && e.status === "Active",
    );
    if (prevEnroll) prevEnroll.status = "Transferred";

    assignStudentRollAndEnrolment(db, stu, toClassId, roll);
    db.guardianRelationships
      .filter((g) => g.studentId === stu.id)
      .forEach((g) => (g.classId = stu.classId));

    audit(db, actor, "Transferred student", "students", stu.id, before, stu, reason.trim());
    return stu;
  });
}

export async function promoteStudentsViaClerk(studentIds, { targetClassId, targetSessionId, reason }) {
  return transaction((db) => {
    const actor = requireClerk(db, "students.promote");
    check(Array.isArray(studentIds) && studentIds.length > 0, "Select at least one student to promote.");
    const cls = db.classes.find((c) => c.id === targetClassId && c.status !== "Archived");
    check(cls, "Select a valid target class.");
    check(reason?.trim(), "Enter a promotion note.");

    const promoted = [];
    for (const sid of studentIds) {
      const stu = db.students.find((s) => s.id === sid && s.status === "Active");
      if (!stu) continue;
      const before = structuredClone(stu);
      const oldEnrol = db.studentEnrollments.find(
        (e) => e.studentId === sid && e.classId === stu.classId && e.status === "Active",
      );
      if (oldEnrol) oldEnrol.status = "Promoted";

      const nextSession = targetSessionId || cls.sessionId || db.sessionId;
      const peers = db.students.filter(
        (s) => s.id !== stu.id && s.classId === cls.id && s.status !== "Archived",
      );
      const nextRoll = peers.reduce((m, s) => Math.max(m, Number(s.roll) || 0), 0) + 1;
      stu.classId = cls.id;
      stu.sessionId = nextSession;
      stu.roll = nextRoll;

      db.studentEnrollments.unshift({
        id: `enrol-${stu.id}-${uid().slice(0, 6)}`,
        studentId: stu.id,
        classId: cls.id,
        sessionId: nextSession,
        roll: nextRoll,
        status: "Active",
        recordedAt: today(),
      });
      audit(db, actor, "Promoted student", "students", stu.id, before, stu, reason.trim());
      promoted.push(stu.id);
    }
    check(promoted.length > 0, "No active eligible students were promoted.");
    return promoted;
  });
}

export async function archiveOrWithdrawStudentViaClerk(
  studentId,
  targetStatus = "Archived",
  reason,
) {
  return transaction((db) => {
    const actor = requireClerk(db, "students.archive");
    check(
      ["Archived", "Withdrawn", "Active"].includes(targetStatus),
      "Choose a valid status.",
    );
    check(reason?.trim(), "Enter a reason for this status change.");
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student not found.");
    const before = structuredClone(stu);
    stu.status = targetStatus;
    stu.statusUpdatedAt = today();
    stu.statusReason = reason.trim();
    // Deactivate portal login on withdrawal/archive; never delete historical marks/attendance/fees
    const user = db.users.find((u) => u.profileId === stu.id && u.role === "student");
    if (user && targetStatus !== "Active") {
      user.status = "Inactive";
      user.accountStatus = "Disabled";
      stu.accountStatus = "Disabled";
      user.revision += 1;
    } else if (user && targetStatus === "Active") {
      user.status = "Active";
      const nextStatus =
        user.mustChangePassword || user.passwordChangeRequired
          ? "Password Setup Pending"
          : "Active";
      user.accountStatus = nextStatus;
      stu.accountStatus = nextStatus;
    }
    audit(db, actor, `Marked student ${targetStatus}`, "students", stu.id, before, stu, reason.trim());
    return stu;
  });
}

export async function importStudentsCsvViaClerk(rows) {
  return transaction(async (db) => {
    const actor = requireClerk(db, "students.create");
    check(Array.isArray(rows) && rows.length > 0, "No rows found in CSV.");
    const created = [];
    for (const row of rows) {
      if (!row.name || !row.classId) continue;
      const { student } = await createStudentInternal(db, actor, row);
      created.push(student);
    }
    check(created.length > 0, "No valid student rows could be imported.");
    return created;
  });
}

export async function saveAdmissionEnquiry(input, enquiryId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "students.create");
    const applicantName = String(input.applicantName || "").trim();
    const guardianName = String(input.guardianName || "").trim();
    check(applicantName, "Enter the applicant name.");
    check(guardianName, "Enter the parent / guardian name.");
    const existing = enquiryId
      ? db.admissionEnquiries.find((e) => e.id === enquiryId)
      : null;
    check(!enquiryId || existing, "Enquiry not found.");

    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, {
        applicantName,
        guardianName,
        guardianPhone: String(input.guardianPhone || "").trim(),
        guardianEmail: String(input.guardianEmail || "").trim(),
        targetClassId: input.targetClassId || existing.targetClassId,
        followUpDate: input.followUpDate || existing.followUpDate,
        source: input.source || existing.source || "Walk-in",
        notes: String(input.notes || "").trim(),
        status: input.status || existing.status,
      });
      audit(db, actor, "Updated admission enquiry", "admissionEnquiries", existing.id, before, existing);
      return existing;
    }

    const row = {
      id: `enq-${uid().slice(0, 8)}`,
      enquiryNo: `ENQ-${today().slice(0, 4)}-${String(db.admissionEnquiries.length + 1).padStart(3, "0")}`,
      applicantName,
      guardianName,
      guardianPhone: String(input.guardianPhone || "").trim(),
      guardianEmail: String(input.guardianEmail || "").trim(),
      targetClassId: input.targetClassId || "",
      sessionId: input.sessionId || db.sessionId,
      enquiryDate: today(),
      followUpDate: input.followUpDate || "",
      source: input.source || "Walk-in",
      notes: String(input.notes || "").trim(),
      status: input.status || "New",
      handledBy: clerk?.name || "Office Clerk",
      createdAt: stamp(),
    };
    db.admissionEnquiries.unshift(row);
    audit(db, actor, "Logged admission enquiry", "admissionEnquiries", row.id, null, row);
    return row;
  });
}

export async function saveAdmissionApplication(input, appId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "students.create");
    const applicantName = String(input.applicantName || "").trim();
    check(applicantName, "Enter the applicant name.");
    check(input.targetClassId, "Select target class and section.");
    const existing = appId
      ? db.admissionApplications.find((a) => a.id === appId)
      : null;
    check(!appId || existing, "Application not found.");

    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, {
        name: `Admission · ${applicantName}`,
        applicantName,
        dob: input.dob || existing.dob,
        gender: input.gender || existing.gender,
        guardianName: String(input.guardianName || "").trim(),
        relationship: input.relationship || existing.relationship || "Guardian",
        phone: String(input.phone || "").trim(),
        email: String(input.email || "").trim(),
        address: String(input.address || "").trim(),
        targetClassId: input.targetClassId,
        previousSchool: String(input.previousSchool || "").trim(),
        documentChecklist: input.documentChecklist || existing.documentChecklist || {},
        remarks: String(input.remarks || "").trim(),
        status: input.status || existing.status,
      });
      audit(db, actor, "Updated admission application", "admissionApplications", existing.id, before, existing);
      return existing;
    }

    const row = {
      id: `app-${uid().slice(0, 8)}`,
      applicationNo: `APP-${today().slice(0, 4)}-${String(db.admissionApplications.length + 1).padStart(3, "0")}`,
      name: `Admission · ${applicantName}`,
      applicantName,
      dob: input.dob || "",
      gender: input.gender || "Female",
      guardianName: String(input.guardianName || "").trim(),
      relationship: input.relationship || "Father",
      phone: String(input.phone || "").trim(),
      email: String(input.email || "").trim(),
      address: String(input.address || "").trim(),
      targetClassId: input.targetClassId,
      sessionId: input.sessionId || db.sessionId,
      previousSchool: String(input.previousSchool || "").trim(),
      documentChecklist: input.documentChecklist || {
        birthCertificate: false,
        transferCertificate: false,
        photo: false,
        addressProof: false,
      },
      submittedDate: today(),
      status: input.submitForReview ? "Under Review" : "Approved",
      convertedStudentId: "",
      remarks: String(input.remarks || "").trim(),
      createdAt: stamp(),
    };
    db.admissionApplications.unshift(row);
    audit(db, actor, "Submitted admission application", "admissionApplications", row.id, null, row);
    return row;
  });
}

export async function convertApplicationToStudent(applicationId, overrides = {}) {
  if(isFirebaseConfigured()){
    const app=readDatabase().admissionApplications.find(a=>a.id===applicationId);
    check(app?.status==="Approved","Choose an approved admission.");
    return createStudentViaClerk({...app,...overrides,applicationId,name:app.applicantName,classId:overrides.classId||app.targetClassId,idempotencyKey:"admission-"+applicationId});
  }
  return transaction(async (db) => {
    const actor = requireClerk(db, "students.create");
    const app = db.admissionApplications.find((a) => a.id === applicationId);
    check(app, "Admission application not found.");
    check(!app.convertedStudentId, "This application has already been converted to a student record.");
    check(
      app.status === "Approved",
      "Only Approved admission applications can be enrolled directly.",
    );
    const before = structuredClone(app);
    const { student, credentials } = await createStudentInternal(db, actor, {
      name: app.applicantName,
      classId: overrides.classId || app.targetClassId,
      dob: app.dob,
      gender: app.gender,
      guardianName: app.guardianName,
      relationship: app.relationship,
      phone: app.phone,
      email: app.email,
      address: app.address,
      previousSchool: app.previousSchool,
      admission: overrides.admission,
      roll: overrides.roll,
    });
    app.convertedStudentId = student.id;
    app.status = "Converted";
    app.convertedAt = today();
    audit(db, actor, "Converted application to student", "admissionApplications", app.id, before, app);
    return { ...student, _credentials: credentials };
  });
}
