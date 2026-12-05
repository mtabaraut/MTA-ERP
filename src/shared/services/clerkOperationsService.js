import { audit, readDatabase, transaction, uid } from "../database/database.js";
import { requireClerk } from "./authService.js";
import { getEffectiveClerkPermissions } from "../utils/clerkPermissions.js";
import { today } from "../utils/dates.js";

const stamp = () => new Date().toISOString();

function check(ok, message) {
  if (!ok) throw Error(message);
}

/**
 * Returns the live workspace filtered and sanitized for the active Clerk.
 * Strips credential verifiers/salts AND excludes restricted teacher salary/payroll records.
 */
export function readClerkWorkspace() {
  const db = readDatabase();
  const actor = requireClerk(db, null, { allowPreview: true });
  const clerkProfile =
    (db.clerks || []).find((c) => c.id === actor.clerkProfileId) || null;
  const permissions = [...getEffectiveClerkPermissions(db, actor)];

  const sanitizedUsers = (db.users || []).map((u) => {
    const copy = { ...u };
    delete copy.salt;
    delete copy.verifier;
    return copy;
  });

  // Never expose payroll salaries or payslip payout details inside Clerk workspace
  return {
    ...db,
    users: sanitizedUsers,
    payrollRecords: [],
    actor,
    clerkProfile,
    clerkPermissions: permissions,
  };
}

export async function assignTeacherViaClerk(input) {
  return transaction((db) => {
    const actor = requireClerk(db, "teachers.assign");
    const teacher = db.teachers.find(
      (t) => t.id === input.teacherId && t.status !== "Archived",
    );
    const cls = db.classes.find(
      (c) => c.id === input.classId && c.status !== "Archived",
    );
    check(teacher, "Choose an active teacher.");
    check(cls, "Choose an active class.");
    const assignmentType = input.classTeacher
      ? "Class Teacher"
      : input.assignmentType || "Subject Teacher";
    if (!input.classTeacher) {
      check(
        input.subjectId && db.subjects.some((s) => s.id === input.subjectId),
        "Choose a subject.",
      );
    }
    const existingDup = db.teacherAssignments.some(
      (a) =>
        a.status !== "Archived" &&
        a.classId === cls.id &&
        (input.classTeacher
          ? a.classTeacher
          : a.teacherId === teacher.id && a.subjectId === input.subjectId),
    );
    check(
      !existingDup,
      input.classTeacher
        ? "This class already has an active Class Teacher."
        : "This teacher is already allocated to this class and subject.",
    );

    const record = {
      id: `ta-${uid().slice(0, 8)}`,
      teacherId: teacher.id,
      classId: cls.id,
      subjectId: input.classTeacher ? input.subjectId || "" : input.subjectId,
      sessionId: cls.sessionId || db.sessionId,
      classTeacher: Boolean(input.classTeacher),
      assignmentType,
      status: "Active",
      startDate: input.startDate || today(),
      endDate: input.endDate || "",
    };
    db.teacherAssignments.push(record);
    audit(db, actor, "Assigned teacher allocation", "teacherAssignments", record.id, null, record);
    return record;
  });
}

export async function endTeacherAllocationViaClerk(allocationId, reason) {
  return transaction((db) => {
    const actor = requireClerk(db, "teachers.assign");
    check(reason?.trim(), "Enter a reason for ending this allocation.");
    const rec = db.teacherAssignments.find((a) => a.id === allocationId);
    check(rec, "Teacher allocation not found.");
    const before = structuredClone(rec);
    rec.status = "Archived";
    rec.endDate = today();
    audit(db, actor, "Ended teacher allocation", "teacherAssignments", rec.id, before, rec, reason.trim());
    return rec;
  });
}

export async function saveTimetableSlotViaClerk(input, slotId = null) {
  return transaction((db) => {
    const actor = requireClerk(
      db,
      slotId ? "timetable.edit" : "timetable.create",
    );
    const cls = db.classes.find((c) => c.id === input.classId && c.status !== "Archived");
    check(cls, "Select an active class and section.");
    const teacher = db.teachers.find(
      (t) => t.id === input.teacherId && t.status !== "Archived",
    );
    check(teacher, "Select an active teacher.");
    const kind = input.kind || "Lesson";
    if (kind === "Lesson") {
      check(input.subjectId, "Select a subject for this period.");
    }
    const day = Number(input.day);
    const period = Number(input.period);
    check(day >= 1 && day <= 6, "Select a valid school day (Mon–Sat).");
    check(input.start && input.end && input.end > input.start, "End time must follow start time.");

    const room = String(input.room || cls.room || "").trim();
    const sessionId = input.sessionId || cls.sessionId || db.sessionId;
    const peers = db.timetables.filter(
      (p) => p.id !== slotId && p.status !== "Archived" && p.sessionId === sessionId,
    );
    const clash = peers.find(
      (p) =>
        Number(p.day) === day &&
        p.start < input.end &&
        input.start < p.end &&
        (p.teacherId === teacher.id ||
          p.classId === cls.id ||
          (room && (p.room || db.classes.find((c) => c.id === p.classId)?.room) === room)),
    );
    check(!clash, "Timetable conflict detected for teacher, class or room.");

    const existing = slotId ? db.timetables.find((p) => p.id === slotId) : null;
    check(!slotId || existing, "Timetable slot not found.");
    const next = {
      id: existing?.id || `tt-${uid().slice(0, 8)}`,
      classId: cls.id,
      subjectId: kind === "Lesson" ? input.subjectId : "",
      teacherId: teacher.id,
      sessionId,
      day,
      period: period || existing?.period || 1,
      start: input.start,
      end: input.end,
      room,
      kind,
      status: input.status || existing?.status || "Draft",
    };

    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, next);
      audit(db, actor, "Updated timetable slot", "timetables", existing.id, before, existing);
      return existing;
    }
    db.timetables.push(next);
    audit(db, actor, "Created timetable slot", "timetables", next.id, null, next);
    return next;
  });
}

export async function deleteTimetableSlotViaClerk(slotId, reason = "Removed slot") {
  return transaction((db) => {
    const actor = requireClerk(db, "timetable.edit");
    const slot = db.timetables.find((p) => p.id === slotId);
    check(slot, "Timetable slot not found.");
    const before = structuredClone(slot);
    slot.status = "Archived";
    audit(db, actor, "Archived timetable slot", "timetables", slot.id, before, slot, reason);
    return slot;
  });
}

export async function publishTimetableViaClerk(classId, sessionId = null, reason = "Published class timetable") {
  return transaction((db) => {
    const actor = requireClerk(db, "timetable.publish");
    const cls = db.classes.find((c) => c.id === classId);
    check(cls, "Class not found.");
    const targetSession = sessionId || cls.sessionId || db.sessionId;
    const slots = db.timetables.filter(
      (p) => p.classId === classId && p.sessionId === targetSession && p.status !== "Archived",
    );
    check(slots.length > 0, "Add at least one timetable slot before publishing.");
    const teacherIds = new Set();
    slots.forEach((p) => {
      p.status = "Published";
      if (p.teacherId) teacherIds.add(p.teacherId);
    });
    const secName = db.sections.find((s) => s.id === cls.sectionId)?.name || "";
    const classTitle = `${cls.name}${secName ? " · " + secName : ""}`;
    for (const tid of teacherIds) {
      db.notifications.unshift({
        id: `notif-tt-${classId}-${tid}-${Date.now()}`,
        teacherId: tid,
        sessionId: targetSession,
        type: "Timetable",
        title: `Timetable updated: ${classTitle}`,
        body: `Class timetable for ${classTitle} has been published by the administrative office.`,
        link: "/teacher/timetable",
        date: today(),
        read: false,
        archived: false,
      });
    }
    audit(db, actor, "Published class timetable", "timetables", classId, null, { classId, count: slots.length }, reason);
    return slots.length;
  });
}

export async function saveExamScheduleSlot(input, scheduleId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "examinations.schedule");
    check(input.examId && input.classId && input.subjectId, "Select examination, class and subject.");
    check(input.examDate && input.startTime && input.endTime, "Enter exam date and timing.");
    check(input.endTime > input.startTime, "End time must follow start time.");
    const room = String(input.room || "").trim();
    check(room, "Enter an examination room or hall.");

    const conflict = (db.examSchedules || []).find(
      (s) =>
        s.id !== scheduleId &&
        s.status !== "Archived" &&
        s.examDate === input.examDate &&
        s.startTime < input.endTime &&
        input.startTime < s.endTime &&
        ((s.classId === input.classId && s.examId === input.examId) ||
          (room && s.room.toLowerCase() === room.toLowerCase()) ||
          (input.invigilatorId && s.invigilatorId === input.invigilatorId)),
    );
    check(
      !conflict,
      "Examination schedule conflict for the selected class, room or invigilator.",
    );

    const existing = scheduleId
      ? db.examSchedules.find((s) => s.id === scheduleId)
      : null;
    check(!scheduleId || existing, "Exam schedule slot not found.");

    const es = db.examinationSubjects.find(
      (x) =>
        x.examId === input.examId &&
        x.classId === input.classId &&
        x.subjectId === input.subjectId,
    );
    if (es) es.examDate = input.examDate;

    const record = {
      id: existing?.id || `exsch-${uid().slice(0, 8)}`,
      examId: input.examId,
      classId: input.classId,
      subjectId: input.subjectId,
      sessionId: input.sessionId || db.sessionId,
      examDate: input.examDate,
      startTime: input.startTime,
      endTime: input.endTime,
      room,
      invigilatorId: input.invigilatorId || "",
      instructions: String(input.instructions || "").trim(),
      status: "Scheduled",
    };

    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, record);
      audit(db, actor, "Updated exam date sheet slot", "examSchedules", existing.id, before, existing);
      return existing;
    }
    db.examSchedules.push(record);
    audit(db, actor, "Scheduled exam paper", "examSchedules", record.id, null, record);
    return record;
  });
}

export async function deleteExamScheduleSlot(scheduleId) {
  return transaction((db) => {
    const actor = requireClerk(db, "examinations.schedule");
    const rec = db.examSchedules.find((s) => s.id === scheduleId);
    check(rec, "Schedule item not found.");
    const before = structuredClone(rec);
    rec.status = "Archived";
    audit(db, actor, "Removed exam schedule slot", "examSchedules", rec.id, before, rec);
    return rec;
  });
}

export async function submitAttendanceCorrectionViaClerk(
  attendanceId,
  studentId,
  correctedStatus,
  reason,
) {
  return transaction((db) => {
    const actor = requireClerk(db, "attendance.correct");
    check(reason?.trim(), "Enter a reason for attendance correction.");
    check(
      ["Present", "Absent", "Late"].includes(correctedStatus),
      "Select a valid attendance status.",
    );
    const rec = db.attendance.find((a) => a.id === attendanceId);
    check(rec, "Attendance register record not found.");
    check(
      Object.hasOwn(rec.marks || {}, studentId),
      "Student is not present in this attendance register.",
    );
    const before = structuredClone(rec);
    rec.marks[studentId] = correctedStatus;
    audit(
      db,
      actor,
      "Corrected student attendance (Clerk)",
      "attendance",
      rec.id,
      before,
      rec,
      reason.trim(),
    );
    return rec;
  });
}

export async function generateCertificateViaClerk(studentId, input) {
  return transaction((db) => {
    const actor = requireClerk(db, "certificates.generate");
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student not found.");
    const template = db.certificateTemplates.find(
      (t) => t.id === input.templateId || t.type === input.type,
    );
    check(template, "Select a certificate type.");
    const purpose = String(input.purpose || input.reason || "").trim();
    check(purpose, "Enter the certificate purpose or remarks.");
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const requiresApproval = Boolean(template.requiresApproval);
    const year = today().slice(0, 4);
    const seq = (db.certificateRecords || []).length + 1;

    const record = {
      id: `cert-${uid().slice(0, 8)}`,
      certificateNumber: requiresApproval
        ? ""
        : `MTA/CERT/${year}/${String(seq).padStart(4, "0")}`,
      templateId: template.id,
      type: template.type,
      name: `${template.type} · ${stu.name}`,
      studentId: stu.id,
      classId: stu.classId,
      sessionId: stu.sessionId || db.sessionId,
      purpose,
      reason: String(input.leavingReason || purpose).trim(),
      issuedDate: requiresApproval ? "" : today(),
      issuedBy: clerk?.name || "Office Clerk",
      requestedById: actor.clerkProfileId,
      status: requiresApproval ? "Pending" : "Issued",
      isSample: true,
      createdAt: stamp(),
    };
    db.certificateRecords.unshift(record);
    audit(
      db,
      actor,
      requiresApproval ? "Requested certificate approval" : "Issued certificate",
      "certificateRecords",
      record.id,
      null,
      record,
      purpose,
    );
    return record;
  });
}

export async function saveStudentDocument(studentId, input, docId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "documents.manage");
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student not found.");
    const documentType = String(input.documentType || "").trim();
    const fileName = String(input.fileName || "").trim();
    check(documentType, "Select or enter a document type.");
    check(fileName, "Enter the file name or document label.");

    const existing = docId ? db.studentDocuments.find((d) => d.id === docId) : null;
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const record = {
      id: existing?.id || `sdoc-${uid().slice(0, 8)}`,
      studentId: stu.id,
      classId: stu.classId,
      documentType,
      fileName,
      referenceNumber: String(input.referenceNumber || "").trim(),
      status: input.status || "Pending",
      verifiedBy:
        input.status === "Verified" ? clerk?.name || "Office Clerk" : "",
      verifiedAt: input.status === "Verified" ? today() : "",
      notes: String(input.notes || "").trim(),
    };
    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, record);
      audit(db, actor, "Updated student document", "studentDocuments", existing.id, before, existing);
      return existing;
    }
    db.studentDocuments.unshift(record);
    audit(db, actor, "Added student document record", "studentDocuments", record.id, null, record);
    return record;
  });
}

export async function verifyStudentDocument(docId, status, notes = "") {
  return transaction((db) => {
    const actor = requireClerk(db, "documents.manage");
    check(["Pending", "Verified", "Incomplete", "Rejected"].includes(status), "Invalid document status.");
    const doc = db.studentDocuments.find((d) => d.id === docId);
    check(doc, "Document record not found.");
    const before = structuredClone(doc);
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    doc.status = status;
    doc.notes = notes.trim() || doc.notes;
    if (status === "Verified") {
      doc.verifiedBy = clerk?.name || "Office Clerk";
      doc.verifiedAt = today();
    }
    audit(db, actor, `Marked document ${status}`, "studentDocuments", doc.id, before, doc);
    return doc;
  });
}

export async function recordIdCardGeneration(input) {
  return transaction((db) => {
    const actor = requireClerk(db, ["students.view", "certificates.generate"]);
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const entry = {
      id: `idc-${uid().slice(0, 8)}`,
      kind: input.kind || "Student",
      classId: input.classId || "",
      count: Number(input.count || 1),
      generatedBy: clerk?.name || "Office Clerk",
      generatedAt: stamp(),
    };
    db.idCardHistory.unshift(entry);
    audit(db, actor, "Generated ID cards PDF", "idCardHistory", entry.id, null, entry);
    return entry;
  });
}

export async function publishNoticeViaClerk(input, noticeId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "notices.publish");
    const title = String(input.title || "").trim();
    const body = String(input.body || input.description || "").trim();
    check(title, "Enter notice title.");
    check(body, "Enter notice details.");
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const existing = noticeId ? db.notices.find((n) => n.id === noticeId) : null;
    const record = {
      id: existing?.id || `notice-${uid().slice(0, 8)}`,
      title,
      body,
      category: input.category || "Administrative Notice",
      audience: input.audience || "All Staff & Students",
      priority: input.priority || "Normal",
      pinned: Boolean(input.pinned),
      date: input.date || today(),
      sessionId: input.sessionId || db.sessionId,
      sender: clerk?.name ? `${clerk.name} (Office)` : "School Office",
      status: "Published",
      readBy: existing?.readBy || [],
      attachments: input.attachments || [],
    };
    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, record);
      audit(db, actor, "Updated notice", "notices", existing.id, before, existing);
      return existing;
    }
    db.notices.unshift(record);
    audit(db, actor, "Published notice", "notices", record.id, null, record);
    return record;
  });
}

export async function saveEventViaClerk(input, eventId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "notices.publish");
    const title = String(input.title || "").trim();
    check(title, "Enter event title.");
    check(input.date, "Select event date.");
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const existing = eventId
      ? db.academicEvents.find((e) => e.id === eventId)
      : null;
    const record = {
      id: existing?.id || `ev-${uid().slice(0, 8)}`,
      title,
      category: input.category || "School events",
      date: input.date,
      endDate: input.endDate || input.date,
      startTime: input.startTime || "09:00",
      endTime: input.endTime || "13:00",
      location: String(input.location || "Mother Teresa Academy Campus").trim(),
      description: String(input.description || "").trim(),
      organiser: clerk?.name || "School Office",
      sessionId: input.sessionId || db.sessionId,
      status: "Published",
      editable: true,
      attachments: [],
    };
    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, record);
      audit(db, actor, "Updated academic event", "academicEvents", existing.id, before, existing);
      return existing;
    }
    db.academicEvents.push(record);
    audit(db, actor, "Scheduled academic event", "academicEvents", record.id, null, record);
    return record;
  });
}

export async function recordClerkExport(reportName, format = "CSV") {
  return transaction((db) => {
    const actor = requireClerk(db, "reports.export", { allowPreview: true });
    if (actor.mode !== "Preview") {
      audit(
        db,
        actor,
        `Exported ${format} report`,
        "reports",
        reportName,
        null,
        { reportName, format },
      );
    }
  });
}
