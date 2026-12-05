import { classInfo } from "../utils/records.js";
import { today } from "../../shared/utils/dates.js";
import { normalizeParentPhone } from "../../shared/utils/phoneUtils.js";

export { normalizeParentPhone };

function effectiveAssignment(assignment, date = today()) {
  return (
    assignment &&
    !["Archived", "Inactive", "Cancelled"].includes(assignment.status) &&
    (!assignment.startDate || assignment.startDate <= date) &&
    (!assignment.endDate || assignment.endDate >= date)
  );
}

function getAuthorisedClassIds(db) {
  const teacherId = db?.teachers?.[0]?.id;
  const activeSessionId = db?.sessionId;
  const assignments = db?.teacherAssignments || [];
  const validClasses = (db?.classes || []).filter(
    (c) =>
      c.status !== "Archived" &&
      (!c.sessionId || !activeSessionId || c.sessionId === activeSessionId),
  );
  const validClassSet = new Set(validClasses.map((c) => c.id));

  if (!assignments.length || !teacherId) {
    return new Set();
  }

  return new Set(
    assignments
      .filter(
        (a) =>
          a.teacherId === teacherId &&
          effectiveAssignment(a) &&
          (!a.sessionId || !activeSessionId || a.sessionId === activeSessionId) &&
          validClassSet.has(a.classId),
      )
      .map((a) => a.classId),
  );
}

/**
 * Derive deduplicated guardian contacts directly from live shared student and guardianRelationships records.
 */
export function getStudentGuardianContacts(db, student) {
  const rawList = [];
  const relationships = (db?.guardianRelationships || [])
    .filter((gr) => gr.studentId === student.id)
    .sort((a, b) => Number(b.isPrimary !== false) - Number(a.isPrimary !== false));

  for (const gr of relationships) {
    const isPrimary = gr.isPrimary !== false;
    const resolvedName =
      isPrimary && student.guardianName ? student.guardianName : gr.guardianName;
    const resolvedRelation =
      isPrimary && student.relationship ? student.relationship : gr.relationship;
    const resolvedPhone = isPrimary
      ? student.phone !== undefined
        ? student.phone
        : gr.phone
      : gr.phone;
    rawList.push({
      id: gr.id,
      guardianName: resolvedName || "Guardian",
      relationship: resolvedRelation || "Guardian",
      phone: resolvedPhone || "",
      isPrimary,
    });
  }

  if (!rawList.length) {
    const primaryName =
      student.guardianName ||
      student.fatherName ||
      student.motherName ||
      "Parent / Guardian";
    const primaryRel =
      student.relationship ||
      (student.guardianName
        ? "Guardian"
        : student.fatherName
          ? "Father"
          : student.motherName
            ? "Mother"
            : "Guardian");
    rawList.push({
      id: `stu-primary-${student.id}`,
      guardianName: primaryName,
      relationship: primaryRel,
      phone: student.phone || "",
      isPrimary: true,
    });
  }

  if (student.emergencyContact) {
    rawList.push({
      id: `stu-emergency-${student.id}`,
      guardianName:
        student.fatherName ||
        student.motherName ||
        student.guardianName ||
        "Emergency Contact",
      relationship: "Emergency Contact",
      phone: student.emergencyContact,
      isPrimary: false,
    });
  }

  const seen = new Set();
  const contacts = [];
  for (const item of rawList) {
    const normalized = normalizeParentPhone(item.phone);
    const dedupeKey = [
      item.guardianName.trim().toLowerCase(),
      item.relationship.trim().toLowerCase(),
      normalized.whatsappNumber || normalized.raw.trim().toLowerCase(),
    ].join("|");
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    contacts.push({
      id: item.id,
      guardianName: item.guardianName.trim() || "Parent / Guardian",
      relationship: item.relationship.trim() || "Guardian",
      isPrimary: Boolean(item.isPrimary),
      phone: normalized,
    });
  }

  return contacts;
}

/**
 * Build the authorised student -> parent contact directory for the logged-in teacher.
 * Enforces active academic session, active class assignment, and Active student status.
 */
export function getParentDirectory(db) {
  const authorisedClassIds = getAuthorisedClassIds(db);
  const activeSessionId = db?.sessionId;

  const entries = (db?.students || [])
    .filter(
      (s) =>
        s.status === "Active" &&
        authorisedClassIds.has(s.classId) &&
        (!s.sessionId || !activeSessionId || s.sessionId === activeSessionId),
    )
    .map((student) => {
      const info = classInfo(db, student.classId);
      const contacts = getStudentGuardianContacts(db, student);
      const primaryContact = contacts[0];
      const hasAvailableContact = contacts.some(
        (c) => c.phone.status === "valid",
      );
      return {
        student,
        classInfo: info,
        contacts,
        primaryContact,
        hasAvailableContact,
      };
    })
    .filter((entry) => Boolean(entry.classInfo))
    .sort(
      (a, b) =>
        a.classInfo.label.localeCompare(b.classInfo.label) ||
        Number(a.student.roll || 0) - Number(b.student.roll || 0) ||
        a.student.name.localeCompare(b.student.name),
    );

  return {
    entries,
    summary: {
      totalStudents: entries.length,
      availableContacts: entries.filter((e) => e.hasAvailableContact).length,
      missingContacts: entries.filter((e) => !e.hasAvailableContact).length,
    },
  };
}

/**
 * Primary authorised guardian records per authorised active student (consumed by PTM scheduling).
 */
export function getAuthorisedGuardians(db) {
  return getParentDirectory(db).entries.map((entry) => ({
    id: entry.primaryContact.id,
    studentId: entry.student.id,
    classId: entry.student.classId,
    guardianName: entry.primaryContact.guardianName,
    relationship: entry.primaryContact.relationship,
    phone: entry.primaryContact.phone.raw,
    student: entry.student,
    classInfo: entry.classInfo,
  }));
}

export function canInitiateExternalContact({ contact, session }) {
  if (session?.mode === "Preview") return false;
  return contact?.phone?.status === "valid";
}
