import { jsPDF } from "jspdf";
import { sendEmailVerification, verifyBeforeUpdateEmail } from "firebase/auth";

import {
  callBackend,
  getFirebaseAuth,
  isFirebaseConfigured,
} from "../../config/firebase/index.js";
import { audit, readDatabase, transaction, uid } from "../database/database.js";
import {
  requireAdmin,
  requireClerk,
  requireStudent,
  sessionFor,
  verifier,
} from "./authService.js";
import {
  isValidStudentMobile,
  normalizeStudentMobile,

} from "../utils/studentId.js";
import { generateTemporaryPassword } from "../utils/passwordPolicy.js";
import {
  checkRateLimit,
  recordRateLimitAttempt,
} from "../utils/rateLimiter.js";
import { today } from "../utils/dates.js";

const stamp = () => new Date().toISOString();

function check(ok, message) {
  if (!ok) throw Error(message);
}

/**
 * Computes consistent student portal account status indicator across portals.
 */
export function deriveStudentAccountState(student, user) {
  if (!student) {
    return { status: "Account Not Created", tone: "neutral" };
  }
  if (student.provisioningStatus === "Provisioning Failed") {
    return { status: "Provisioning Failed", tone: "red" };
  }
  if (!student.studentId || !user || (!student.authUid && !user.uid && !user.authUid)) {
    return { status: "Account Not Created", tone: "amber" };
  }
  if (
    ["Archived", "Withdrawn", "Inactive"].includes(student.status) ||
    user.status !== "Active" ||
    user.accountStatus === "Disabled" ||
    student.accountStatus === "Disabled"
  ) {
    return { status: "Disabled", tone: "red" };
  }
  if (user.mustChangePassword || user.passwordChangeRequired || student.accountStatus === "Password Setup Pending") {
    return { status: "Password Setup Pending", tone: "amber" };
  }
  return { status: "Active", tone: "green" };
}

function classAndSectionLabel(db, classId) {
  const cls = (db?.classes || []).find((c) => c.id === classId);
  if (!cls) return { className: "—", sectionName: "" };
  const sec = (db?.sections || []).find((s) => s.id === cls.sectionId);
  return {
    className: cls.name || "—",
    sectionName: sec?.name || "",
  };
}

function requireAdminOrPermittedClerk(db, clerkPermission) {
  const actor = sessionFor(db);
  if (!actor) throw Error("Authentication required.");
  if (actor.role === "admin" && !actor.actingProfileId && !actor.actingTeacherId) {
    return { ...requireAdmin(db), isClerk: false };
  }
  if (
    actor.role === "clerk" ||
    (actor.role === "admin" && actor.actingRole === "clerk")
  ) {
    return { ...requireClerk(db, clerkPermission), isClerk: true };
  }
  throw Error(
    "Only Super Admin or explicitly authorised Office Clerks can manage student portal accounts.",
  );
}

/**
 * Resets a student's password and issues a one-time unique temporary password.
 * Strictly restricted to Super Admin or Clerks granted `students.resetPassword`.
 * Teachers and unauthorised Clerks are denied.
 */
export async function resetStudentPassword(
  studentProfileId,
  { reason = "", identityVerified = false } = {},
) {
  check(identityVerified === true, "Confirm student or guardian identity verification first.");
  check(String(reason || "").trim().length >= 3, "Enter a brief audit reason for the password reset.");

  const currentDb = readDatabase();
  const previewActor = requireAdminOrPermittedClerk(currentDb, "students.resetPassword");
  const rateKey = `stu_reset_${previewActor.userId}_${studentProfileId}`;
  checkRateLimit(rateKey, 8, 15 * 60 * 1000);
  recordRateLimitAttempt(rateKey, 15 * 60 * 1000);

  if (isFirebaseConfigured()) return {...await callBackend("adminResetStudentPassword", {
    profileId: studentProfileId,
    reason: String(reason).trim(),
    identityVerified: true,
  }), profileId:studentProfileId,role:"student",studentName:currentDb.students.find(s=>s.id===studentProfileId)?.name};

  return transaction(async (db) => {
    const actor = requireAdminOrPermittedClerk(db, "students.resetPassword");
    const student = (db.students || []).find((s) => s.id === studentProfileId);
    check(student, "Student record not found.");
    const user = (db.users || []).find(
      (u) => u.profileId === student.id && u.role === "student",
    );
    check(user, "This student does not have an active portal account yet. Provision an account first.");

    const tempPassword = generateTemporaryPassword(14);
    const salt = uid();
    const nextVerifier = await verifier(tempPassword, salt);
    const now = stamp();

    const before = {
      id: user.id,
      status: user.status,
      accountStatus: user.accountStatus,
      mustChangePassword: Boolean(user.mustChangePassword),
      revision: user.revision,
    };

    user.salt = salt;
    user.verifier = nextVerifier;
    user.mustChangePassword = true;
    user.passwordChangeRequired = true;
    user.accountStatus = "Password Setup Pending";
    user.lastResetAt = now;
    user.revision = Number(user.revision || 1) + 1;

    student.accountStatus = "Password Setup Pending";

    audit(
      db,
      actor,
      "Reset student portal password",
      "students",
      student.id,
      before,
      {
        studentId: student.studentId || user.studentId,
        accountStatus: "Password Setup Pending",
        tokensRevoked: true,
      },
      String(reason).trim(),
    );

    const { className, sectionName } = classAndSectionLabel(db, student.classId);
    return {
      profileId: student.id,
      userId: user.id,
      authUid: student.authUid || user.authUid || user.uid || "",
      studentId: student.studentId || user.loginId,
      admission: student.admission || "",
      loginId: student.studentId || user.loginId,
      studentName: student.name,
      className,
      sectionName,
      photo: student.photo || "",
      temporaryPassword: tempPassword,
      accountStatus: "Password Setup Pending",
      studentPortalUrl: "/student/login",
      role: "student",
    };
  });
}

/**
 * Activate, deactivate, force password change, or revoke sessions for a student account.
 */
export async function manageStudentAccount(studentProfileId, action, reason) {
  check(
    ["activate", "deactivate", "requirePasswordChange", "revokeSessions"].includes(action),
    "Choose a valid account management action.",
  );
  check(String(reason || "").trim().length >= 3, "Enter a reason for this action.");

  if(isFirebaseConfigured()) { requireAdminOrPermittedClerk(readDatabase(),"students.manageAccounts"); return callBackend("adminManageStudentAccount", {
    profileId: studentProfileId,
    action,
    reason: String(reason).trim(),
  }); }

  return transaction((db) => {
    const actor = requireAdminOrPermittedClerk(db, "students.manageAccounts");
    const student = (db.students || []).find((s) => s.id === studentProfileId);
    check(student, "Student record not found.");
    const user = (db.users || []).find(
      (u) => u.profileId === student.id && u.role === "student",
    );
    check(user, "Student portal account has not been provisioned yet.");

    const before = {
      status: user.status,
      accountStatus: user.accountStatus,
      mustChangePassword: Boolean(user.mustChangePassword),
      revision: user.revision,
    };

    if (action === "deactivate") {
      user.status = "Inactive";
      user.accountStatus = "Disabled";
      user.revision = Number(user.revision || 1) + 1;
      student.accountStatus = "Disabled";
    } else if (action === "activate") {
      check(
        student.status === "Active",
        "Restore the student from Archived/Withdrawn status before activating portal access.",
      );
      user.status = "Active";
      const nextStatus =
        user.mustChangePassword || user.passwordChangeRequired
          ? "Password Setup Pending"
          : "Active";
      user.accountStatus = nextStatus;
      student.accountStatus = nextStatus;
    } else if (action === "requirePasswordChange") {
      user.mustChangePassword = true;
      user.passwordChangeRequired = true;
      user.accountStatus = "Password Setup Pending";
      user.revision = Number(user.revision || 1) + 1;
      student.accountStatus = "Password Setup Pending";
    } else if (action === "revokeSessions") {
      user.revision = Number(user.revision || 1) + 1;
    }

    audit(
      db,
      actor,
      `Student account: ${action}`,
      "students",
      student.id,
      before,
      {
        studentId: student.studentId || user.loginId,
        status: user.status,
        accountStatus: user.accountStatus,
        mustChangePassword: Boolean(user.mustChangePassword),
      },
      String(reason).trim(),
    );

    return {
      profileId: student.id,
      studentId: student.studentId,
      accountStatus: student.accountStatus,
    };
  });
}

/**
 * Provisions a Student ID and/or portal account for an unprovisioned student cleanly
 * without overwriting an existing valid Student ID, Firebase UID, or password.
 */
export async function provisionSingleStudentAccount(
  studentProfileId,
  reason = "Provisioned Student Portal account",
) {
  if(isFirebaseConfigured()) throw Error("Existing accounts require the reviewed server migration. No records were changed.");
  check(String(reason || "").trim().length >= 3, "Enter an audit reason.");

  return transaction(async (db) => {
    const actor = requireAdminOrPermittedClerk(db, "students.create");
    const student = (db.students || []).find((s) => s.id === studentProfileId);
    check(student, "Student record not found.");

    const existingUser = (db.users || []).find(
      (u) => u.profileId === student.id && u.role === "student",
    );

    if (student.studentId && student.authUid && existingUser) {
      return {
        alreadyProvisioned: true,
        profileId: student.id,
        studentId: student.studentId,
        studentName: student.name,
        accountStatus: deriveStudentAccountState(student, existingUser).status,
      };
    }

    const mobileId = normalizeStudentMobile(student.studentId || student.phone);
    check(
      isValidStudentMobile(mobileId),
      "Add a valid mobile number to this student's profile before creating a Student Portal account.",
    );
    check(
      !db.students.some(
        (s) =>
          s.id !== student.id &&
          normalizeStudentMobile(s.studentId || s.phone) === mobileId,
      ) &&
        !db.users.some(
          (u) =>
            u.profileId !== student.id &&
            u.role === "student" &&
            normalizeStudentMobile(u.studentId || u.loginId) === mobileId,
        ),
      "Another student already uses this mobile number.",
    );

    student.studentId = mobileId;
    student.phone ||= mobileId;
    student.authUid ||= `fb-stu-${uid().slice(0, 12)}`;
    student.provisioningStatus = "Provisioned";

    let tempPassword = null;
    let user = existingUser;
    if (!user) {
      tempPassword = generateTemporaryPassword(14);
      const salt = uid();
      const isInactive = student.status !== "Active";
      user = {
        id: uid(),
        uid: student.authUid,
        authUid: student.authUid,
        profileId: student.id,
        studentId: student.studentId,
        name: student.name,
        loginId: student.studentId,
        role: "student",
        status: isInactive ? "Inactive" : "Active",
        accountStatus: isInactive ? "Disabled" : "Password Setup Pending",
        permissions: [],
        createdAt: stamp(),
        revision: 1,
        mustChangePassword: true,
        passwordChangeRequired: true,
        passwordChangedAt: null,
        lastLoginAt: null,
        recoveryEmail: String(student.email || "").trim(),
        recoveryEmailVerified: false,
        salt,
        verifier: await verifier(tempPassword, salt),
      };
      db.users.push(user);
    }

    student.accountStatus = deriveStudentAccountState(student, user).status;

    audit(
      db,
      actor,
      "Provisioned student account",
      "students",
      student.id,
      null,
      {
        studentId: student.studentId,
        authUid: student.authUid,
        accountStatus: student.accountStatus,
      },
      String(reason).trim(),
    );

    const { className, sectionName } = classAndSectionLabel(db, student.classId);
    return {
      alreadyProvisioned: false,
      profileId: student.id,
      userId: user.id,
      authUid: student.authUid,
      studentId: student.studentId,
      admission: student.admission || "",
      loginId: student.studentId,
      studentName: student.name,
      className,
      sectionName,
      photo: student.photo || "",
      temporaryPassword: tempPassword,
      accountStatus: student.accountStatus,
      studentPortalUrl: "/student/login",
      role: "student",
    };
  });
}

export function previewBulkStudentProvisioning(db = readDatabase()) {
  const usersByProfile = new Map(
    (db.users || [])
      .filter((u) => u.role === "student")
      .map((u) => [u.profileId, u]),
  );

  const alreadyProvisioned = [];
  const needsProvisioning = [];

  for (const stu of db.students || []) {
    const user = usersByProfile.get(stu.id);
    const mobileId = normalizeStudentMobile(stu.studentId || stu.phone);
    const hasId = isValidStudentMobile(mobileId) && stu.studentId === mobileId;
    const hasAccount = Boolean(user && (stu.authUid || user.uid || user.authUid));
    if (hasId && hasAccount && stu.provisioningStatus !== "Provisioning Failed") {
      alreadyProvisioned.push({ student: stu, state: deriveStudentAccountState(stu, user) });
    } else {
      needsProvisioning.push({
        student: stu,
        missingStudentId: !hasId,
        missingMobile: !isValidStudentMobile(mobileId),
        missingAccount: !user,
        state: deriveStudentAccountState(stu, user),
      });
    }
  }
  return { alreadyProvisioned, needsProvisioning };
}

/**
 * Admin-only bulk provisioning for legacy students missing IDs or auth accounts.
 * Preserves all existing valid Student IDs, auth UIDs, and student passwords.
 */
export async function bulkProvisionStudents(
  profileIds = null,
  reason = "Bulk migration provisioning for existing students",
) {
  if(isFirebaseConfigured()) throw Error("Existing accounts require the reviewed server migration. No records were changed.");
  check(String(reason || "").trim().length >= 3, "Enter a migration reason.");

  return transaction(async (db) => {
    const actor = requireAdmin(db);
    const targets = Array.isArray(profileIds)
      ? db.students.filter((s) => profileIds.includes(s.id))
      : db.students;

    const provisioned = [];
    let preserved = 0;

    for (const stu of targets) {
      const existingUser = (db.users || []).find(
        (u) => u.profileId === stu.id && u.role === "student",
      );
      const mobileId = normalizeStudentMobile(stu.studentId || stu.phone);
      if (isValidStudentMobile(stu.studentId) && stu.authUid && existingUser) {
        preserved++;
        continue;
      }
      if (!isValidStudentMobile(mobileId)) {
        continue;
      }
      const duplicate =
        db.students.some(
          (s) =>
            s.id !== stu.id &&
            normalizeStudentMobile(s.studentId || s.phone) === mobileId,
        ) ||
        db.users.some(
          (u) =>
            u.profileId !== stu.id &&
            u.role === "student" &&
            normalizeStudentMobile(u.studentId || u.loginId) === mobileId,
        );
      if (duplicate) continue;

      stu.studentId = mobileId;
      stu.phone ||= mobileId;
      stu.authUid ||= `fb-stu-${uid().slice(0, 12)}`;
      stu.provisioningStatus = "Provisioned";

      let tempPassword = null;
      let user = existingUser;
      if (!user) {
        tempPassword = generateTemporaryPassword(14);
        const salt = uid();
        const isInactive = stu.status !== "Active";
        user = {
          id: uid(),
          uid: stu.authUid,
          authUid: stu.authUid,
          profileId: stu.id,
          studentId: stu.studentId,
          name: stu.name,
          loginId: stu.studentId,
          role: "student",
          status: isInactive ? "Inactive" : "Active",
          accountStatus: isInactive ? "Disabled" : "Password Setup Pending",
          permissions: [],
          createdAt: stamp(),
          revision: 1,
          mustChangePassword: true,
          passwordChangeRequired: true,
          passwordChangedAt: null,
          lastLoginAt: null,
          recoveryEmail: String(stu.email || "").trim(),
          recoveryEmailVerified: false,
          salt,
          verifier: await verifier(tempPassword, salt),
        };
        db.users.push(user);
      }

      stu.accountStatus = deriveStudentAccountState(stu, user).status;
      const { className, sectionName } = classAndSectionLabel(db, stu.classId);
      provisioned.push({
        profileId: stu.id,
        studentName: stu.name,
        studentId: stu.studentId,
        admission: stu.admission || "",
        className,
        sectionName,
        temporaryPassword: tempPassword,
        accountStatus: stu.accountStatus,
      });
    }

    audit(
      db,
      actor,
      "Bulk provisioned student portal accounts",
      "students",
      "bulk-migration",
      null,
      { provisionedCount: provisioned.length, preservedCount: preserved },
      String(reason).trim(),
    );

    return {
      provisioned,
      preservedCount: preserved,
    };
  });
}

/**
 * Anti-enumeration password reset request from the Student Portal login screen.
 * Only sends recovery emails to verified real addresses; never synthetic internal IDs.
 */
export async function requestStudentPasswordReset(studentIdInput) {
  const normalizedId = normalizeStudentMobile(studentIdInput);
  checkRateLimit(`forgot_stu_${normalizedId || "anon"}`, 5, 15 * 60 * 1000);
  recordRateLimitAttempt(`forgot_stu_${normalizedId || "anon"}`, 15 * 60 * 1000);

  const genericMessage =
    "If this mobile number has a verified recovery email registered, recovery instructions have been sent. Otherwise, please contact the Mother Teresa Academy School Office with your parent/guardian for an identity-verified password reset.";

  if(isFirebaseConfigured()) return callBackend("recoverSchoolPassword",{studentId:normalizedId});
  return {
    ok: true,
    message: genericMessage,
  };
}

/**
 * Allows an authenticated student (or Super Admin/Clerk) to set/verify a real recovery email.
 */
export async function updateStudentRecoveryEmail(recoveryEmail, verifyEmail = false) {
  const email = String(recoveryEmail || "").trim();
  check(
    !email || (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith(".internal")),
    "Enter a valid personal or parent recovery email address.",
  );
  if(isFirebaseConfigured()){
    const user=getFirebaseAuth().currentUser;
    if(!user || !email) throw Error("Sign in and enter your account email.");
    if(email.toLowerCase()===user.email?.toLowerCase()) await sendEmailVerification(user);
    else await verifyBeforeUpdateEmail(user,email);
    return {recoveryEmail:email,recoveryEmailVerified:false};
  }
  return transaction((db) => {
    const actor = requireStudent(db, { allowPasswordSetup: true });
    const stu = (db.students || []).find((s) => s.id === actor.studentId);
    const user = (db.users || []).find((u) => u.id === actor.userId);
    check(stu && user, "Student account not found.");
    stu.recoveryEmail = email;
    stu.recoveryEmailVerified = Boolean(email && verifyEmail);
    user.recoveryEmail = email;
    user.recoveryEmailVerified = Boolean(email && verifyEmail);
    audit(db, actor, "Updated recovery email", "students", stu.id, null, {
      hasRecoveryEmail: Boolean(email),
    });
    return { recoveryEmail: email, recoveryEmailVerified: user.recoveryEmailVerified };
  });
}

/**
 * Downloads a confidential PDF credential slip for a newly created or reset student account.
 */
export function downloadStudentCredentialSlipPdf(
  credentials,
  schoolName = "Mother Teresa Academy",
) {
  if (!credentials?.studentId && !credentials?.loginId) {
    throw Error("Student credentials are unavailable for export.");
  }
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(20, 74, 158);
  doc.rect(0, 0, w, 86, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(schoolName, 40, 38);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("STUDENT PORTAL LOGIN CREDENTIAL SLIP", 40, 60);

  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(220, 38, 38);
  doc.roundedRect(40, 106, w - 80, 42, 6, 6, "FD");
  doc.setTextColor(153, 27, 27);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(
    "CONFIDENTIAL — INTENDED SOLELY FOR THE STUDENT OR AUTHORISED GUARDIAN",
    54,
    126,
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    "Change your temporary password immediately upon first sign-in. Keep this slip in a safe place.",
    54,
    140,
  );

  const rows = [
    ["Student Name", credentials.studentName || "—"],
    [
      "Class & Section",
      [credentials.className, credentials.sectionName].filter(Boolean).join(" · ") || "—",
    ],
    ["Admission Number", credentials.admission || "—"],
    ["Student ID (Mobile No.)", credentials.studentId || credentials.loginId || "—"],
    ["Temporary Password", credentials.temporaryPassword || "One-time already viewed"],
    ["Student Portal URL", `${window?.location?.origin || ""}${credentials.studentPortalUrl || "/student/login"}`],
    ["Account Status", credentials.accountStatus || "Password Setup Pending"],
    ["Issued On", today()],
  ];

  let y = 178;
  doc.setFontSize(11);
  for (const [label, value] of rows) {
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 12, w - 40, y + 12);
    doc.setTextColor(71, 85, 105);
    doc.setFont("helvetica", "bold");
    doc.text(label, 44, y);
    doc.setTextColor(15, 23, 42);
    doc.setFont(
      label === "Temporary Password" || label === "Student ID (Mobile No.)"
        ? "courier"
        : "helvetica",
      "bold",
    );
    doc.text(String(value), 210, y);
    y += 32;
  }

  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    "Note: School staff cannot retrieve passwords after this dialog is closed. Contact the School Office for a reset if lost.",
    40,
    y + 24,
  );

  doc.save(`Credential_Slip_${credentials.studentId || credentials.loginId}.pdf`);
}
