import { DEMO_CLERK_ID, DEMO_CLERK_IDENTITY } from "./demoAuth.js";
import { DEFAULT_CLERK_PERMISSIONS } from "../../../src/shared/constants/permissions.js";
import { dayOffset, today } from "../../../src/shared/utils/dates.js";

const SEEDED_CLERK_VERIFIER =
  "0c89ededa1f1eb780e1cea808b202e713aa75aaa7691f46cdc16c44a6108ced0";
const SEEDED_TIMESTAMP = "2026-04-01T08:30:00.000Z";

export const CLERK_COLLECTIONS = Object.freeze([
  "admissionEnquiries",
  "admissionApplications",
  "feeCategories",
  "feeStructures",
  "feeStructureVersions",
  "studentFeeAssessments",
  "feeInstalments",
  "feePayments",
  "paymentAllocations",
  "feeReceipts",
  "feeReceiptCancellationRequests",
  "feeConcessionRequests",
  "feeConcessions",
  "feeRefundRequests",
  "feeAdjustments",
  "certificateTemplates",
  "certificateRecords",
  "studentDocuments",
  "examSchedules",
  "idCardHistory",
  "approvalRequests",
]);

function buildDefaultFeeCategories() {
  return [
    { id: "fcat-tuition", name: "Tuition Fee", code: "TUI", optional: false, recurring: true, status: "Active", description: "Monthly / quarterly academic tuition fee" },
    { id: "fcat-exam", name: "Examination Fee", code: "EXM", optional: false, recurring: false, status: "Active", description: "Term and board assessment administrative fee" },
    { id: "fcat-library", name: "Library & Labs", code: "LIB", optional: false, recurring: false, status: "Active", description: "Library, science laboratory & smart-class upkeep" },
    { id: "fcat-transport", name: "Transport Fee", code: "TRN", optional: true, recurring: true, status: "Active", description: "Optional school bus transport service" },
    { id: "fcat-admission", name: "Admission Fee", code: "ADM", optional: false, recurring: false, status: "Active", description: "One-time new admission enrolment fee" },
    { id: "fcat-activity", name: "Sports & Co-Curricular", code: "ACT", optional: true, recurring: false, status: "Active", description: "Annual sports day and club activities" },
    { id: "fcat-misc", name: "Miscellaneous / ID Card", code: "MSC", optional: true, recurring: false, status: "Active", description: "ID cards, diary and administrative charges" },
  ];
}

function buildDefaultCertificateTemplates() {
  return [
    {
      id: "cert-tpl-bonafide",
      type: "Bonafide Certificate",
      code: "BON",
      requiresApproval: false,
      description: "Confirms active enrolment and student details at Mother Teresa Academy.",
      bodyTemplate:
        "This is to certify that {{studentName}}, Admission No. {{admissionNo}}, son/daughter of {{guardianName}}, is a bonafide regular student of Class {{className}} for Academic Session {{sessionName}}. Date of Birth as per school register: {{dob}}.",
    },
    {
      id: "cert-tpl-tc",
      type: "Transfer Certificate",
      code: "TC",
      requiresApproval: true,
      description: "Formal School Leaving / Transfer Certificate requiring Super Admin clearance.",
      bodyTemplate:
        "This is to certify that {{studentName}} (Admission No. {{admissionNo}}), ward of {{guardianName}}, studied in Class {{className}} during {{sessionName}} and has cleared school dues as recorded. Reason for leaving: {{reason}}.",
    },
    {
      id: "cert-tpl-character",
      type: "Character Certificate",
      code: "CHR",
      requiresApproval: false,
      description: "Certifies conduct and academic discipline during study at the school.",
      bodyTemplate:
        "Certified that {{studentName}} (Admission No. {{admissionNo}}), student of Class {{className}} in Session {{sessionName}}, bore a good moral character and conducted themselves responsibly in school activities.",
    },
    {
      id: "cert-tpl-fee",
      type: "Fee Payment Certificate",
      code: "FEE",
      requiresApproval: false,
      description: "Consolidated academic year fee payment summary for parent/tax records.",
      bodyTemplate:
        "This certifies that school fees for {{studentName}} (Admission No. {{admissionNo}}, Class {{className}}, Session {{sessionName}}) have been recorded against Student Fee Account #{{accountRef}} as detailed below.",
    },
  ];
}

function inferClassTier(className = "") {
  const name = String(className);
  if (/1[1-2]|XI|XII/i.test(name)) return { label: "Senior Secondary", tuitionPaise: 480000, examPaise: 180000, libPaise: 120000 };
  if (/9|10|IX|X\b/i.test(name)) return { label: "Secondary", tuitionPaise: 420000, examPaise: 150000, libPaise: 100000 };
  return { label: "Middle & Primary", tuitionPaise: 360000, examPaise: 120000, libPaise: 80000 };
}

function seedClerkDemoData(db) {
  db.clerks ??= [];
  db.users ??= [];

  const hasDemoClerk = db.clerks.some((c) => c.id === DEMO_CLERK_ID);
  if (!hasDemoClerk && db.clerks.length === 0) {
    db.clerks.push({
      id: DEMO_CLERK_ID,
      employeeId: DEMO_CLERK_IDENTITY.employeeId,
      name: "Sunita Verma",
      email: DEMO_CLERK_IDENTITY.email,
      phone: "9810456102",
      department: "School Administration",
      designation: "Senior Office Clerk",
      joined: "2022-04-01",
      photo: "/crest.svg",
      status: "Active",
      notes: "Primary office clerk managing admissions, fees, timetables and certificates.",
      createdAt: SEEDED_TIMESTAMP,
    });
  }

  const targetClerk = db.clerks.find((c) => c.id === DEMO_CLERK_ID);
  if (
    targetClerk &&
    !db.users.some((u) => u.profileId === targetClerk.id || u.loginId === DEMO_CLERK_IDENTITY.loginId)
  ) {
    db.users.push({
      id: "clerk-user-demo",
      profileId: targetClerk.id,
      role: "clerk",
      name: targetClerk.name,
      loginId: DEMO_CLERK_IDENTITY.loginId,
      status: "Active",
      permissions: [...DEFAULT_CLERK_PERMISSIONS],
      createdAt: SEEDED_TIMESTAMP,
      revision: 1,
      passwordChangeRequired: false,
      salt: "clerk-local-seed",
      verifier: SEEDED_CLERK_VERIFIER,
    });
  }

  const sessionId = db.sessionId || db.academicSessions?.[0]?.id || "session-2026";
  const refDate = today();

  if (!db.feeCategories.length) {
    db.feeCategories = buildDefaultFeeCategories();
  }
  if (!db.certificateTemplates.length) {
    db.certificateTemplates = buildDefaultCertificateTemplates();
  }

  if (!db.feeStructures.length && (db.classes || []).length) {
    for (const cls of db.classes.filter((c) => c.status !== "Archived")) {
      const tier = inferClassTier(cls.name);
      const secName = db.sections?.find((s) => s.id === cls.sectionId)?.name || "";
      const structureId = `fstr-${cls.id}-${sessionId}`;
      const items = [
        { categoryId: "fcat-tuition", name: "Tuition Fee (Q1–Q4)", amountPaise: tier.tuitionPaise * 4 },
        { categoryId: "fcat-exam", name: "Examination Fee", amountPaise: tier.examPaise },
        { categoryId: "fcat-library", name: "Library & Labs", amountPaise: tier.libPaise },
      ];
      const totalPaise = items.reduce((sum, item) => sum + item.amountPaise, 0);
      db.feeStructures.push({
        id: structureId,
        name: `${cls.name}${secName ? " · " + secName : ""} Standard Fee Plan`,
        sessionId,
        classId: cls.id,
        tier: tier.label,
        version: 1,
        effectiveFrom: dayOffset(-90, refDate),
        status: "Active",
        totalPaise,
        items,
        lateFeeRule: { graceDays: 10, fixedPenaltyPaise: 15000, description: "INR 150 after 10 grace days" },
        instalmentSchedule: [
          { code: "Q1", label: "Term 1 · Apr–Jun", dueOffsetDays: -45, sharePct: 35 },
          { code: "Q2", label: "Term 2 · Jul–Sep", dueOffsetDays: -12, sharePct: 25 },
          { code: "Q3", label: "Term 3 · Oct–Dec", dueOffsetDays: 25, sharePct: 20 },
          { code: "Q4", label: "Term 4 · Jan–Mar", dueOffsetDays: 80, sharePct: 20 },
        ],
        createdAt: SEEDED_TIMESTAMP,
      });
      db.feeStructureVersions.push({
        id: `fver-${structureId}-v1`,
        structureId,
        version: 1,
        sessionId,
        classId: cls.id,
        totalPaise,
        items: structuredClone(items),
        effectiveFrom: dayOffset(-90, refDate),
        recordedBy: "Super Admin",
        recordedAt: SEEDED_TIMESTAMP,
      });
    }
  }

  // Seed fee assessments, instalments, payments & receipts deterministically for seeded students
  if (!db.studentFeeAssessments.length && (db.students || []).length && db.feeStructures.length) {
    let recCounter = 1;
    const yearTag = refDate.slice(0, 4);
    const activeStudents = db.students.filter((s) => s.status !== "Archived");

    activeStudents.forEach((student, idx) => {
      const structure =
        db.feeStructures.find((st) => st.classId === student.classId && st.sessionId === (student.sessionId || sessionId)) ||
        db.feeStructures.find((st) => st.classId === student.classId) ||
        db.feeStructures[0];
      if (!structure) return;

      const assessId = `fasm-${student.id}-${sessionId}`;
      db.studentFeeAssessments.push({
        id: assessId,
        studentId: student.id,
        classId: student.classId,
        sessionId: student.sessionId || sessionId,
        structureId: structure.id,
        structureVersion: structure.version || 1,
        title: `${structure.name} (${structure.items.length} heads)`,
        categoryId: "fcat-tuition",
        amountPaise: structure.totalPaise,
        items: structuredClone(structure.items),
        status: "Active",
        createdAt: SEEDED_TIMESTAMP,
      });

      const q1Paise = Math.round((structure.totalPaise * 35) / 100);
      const q2Paise = Math.round((structure.totalPaise * 25) / 100);
      const q3Paise = Math.round((structure.totalPaise * 20) / 100);
      const q4Paise = structure.totalPaise - (q1Paise + q2Paise + q3Paise);

      const instDefs = [
        { code: "Q1", label: "Term 1 · Apr–Jun", dueDate: dayOffset(-45, refDate), amountPaise: q1Paise },
        { code: "Q2", label: "Term 2 · Jul–Sep", dueDate: dayOffset(-12, refDate), amountPaise: q2Paise },
        { code: "Q3", label: "Term 3 · Oct–Dec", dueDate: dayOffset(25, refDate), amountPaise: q3Paise },
        { code: "Q4", label: "Term 4 · Jan–Mar", dueDate: dayOffset(80, refDate), amountPaise: q4Paise },
      ];

      const studentInstalments = instDefs.map((def, i) => {
        const inst = {
          id: `finst-${student.id}-${i + 1}`,
          assessmentId: assessId,
          studentId: student.id,
          classId: student.classId,
          sessionId: student.sessionId || sessionId,
          code: def.code,
          label: def.label,
          dueDate: def.dueDate,
          amountPaise: def.amountPaise,
          lateFeePaise: 0,
          status: "Pending",
        };
        db.feeInstalments.push(inst);
        return inst;
      });

      // Deterministic realistic mix:
      // idx % 4 === 0 -> Q1+Q2+Q3+Q4 paid (Fully Paid)
      // idx % 4 === 1 -> Q1+Q2 paid (On Track / Partially Paid)
      // idx % 4 === 2 -> Q1 paid, Q2 overdue (Overdue)
      // idx % 4 === 3 -> Unpaid Q1+Q2 overdue (Overdue)
      let payCount = 0;
      if (idx % 4 === 0) payCount = 4;
      else if (idx % 4 === 1) payCount = 2;
      else if (idx % 4 === 2) payCount = 1;

      if (payCount > 0) {
        const paidInsts = studentInstalments.slice(0, payCount);
        const amountPaise = paidInsts.reduce((s, x) => s + x.amountPaise, 0);
        const paymentId = `fpay-seed-${student.id}`;
        const receiptNumber = `MTA/REC/${yearTag}/${String(recCounter++).padStart(4, "0")}`;
        const modes = ["UPI", "Bank Transfer", "Cash", "Card"];
        const mode = modes[idx % modes.length];
        const paymentDate = dayOffset(-18 + (idx % 12), refDate);

        db.feePayments.push({
          id: paymentId,
          studentId: student.id,
          classId: student.classId,
          sessionId: student.sessionId || sessionId,
          amountPaise,
          mode,
          paymentDate,
          referenceNumber: mode === "Cash" ? `CSH-${1000 + idx}` : `TXN-${842100 + idx}`,
          remarks: `Collected for ${paidInsts.map((x) => x.code).join(", ")}`,
          receiptId: `frec-${paymentId}`,
          receiptNumber,
          collectedById: DEMO_CLERK_ID,
          collectedByName: "Sunita Verma",
          status: "Completed",
          createdAt: SEEDED_TIMESTAMP,
        });

        paidInsts.forEach((inst, j) => {
          db.paymentAllocations.push({
            id: `falloc-${paymentId}-${j + 1}`,
            paymentId,
            studentId: student.id,
            assessmentId: assessId,
            instalmentId: inst.id,
            amountPaise: inst.amountPaise,
            createdAt: SEEDED_TIMESTAMP,
          });
        });

        db.feeReceipts.push({
          id: `frec-${paymentId}`,
          receiptNumber,
          paymentId,
          studentId: student.id,
          classId: student.classId,
          sessionId: student.sessionId || sessionId,
          amountPaise,
          mode,
          issuedAt: paymentDate,
          issuedBy: "Sunita Verma",
          reprintCount: 0,
          status: "Active",
          isSample: true,
        });
      }
    });

    // Sample Sibling Concession (Approved) + Pending Concession Request for Admin approval flow
    const firstStu = activeStudents[0];
    const secondStu = activeStudents[1];
    if (firstStu) {
      db.feeConcessions.push({
        id: "fconc-seed-1",
        studentId: firstStu.id,
        classId: firstStu.classId,
        sessionId: firstStu.sessionId || sessionId,
        category: "Sibling Discount",
        amountPaise: 240000,
        reason: "Older sibling enrolled in Class X-A",
        approvedBy: "Super Admin",
        approvedAt: dayOffset(-20, refDate),
        status: "Approved",
      });
    }
    if (secondStu) {
      db.feeConcessionRequests.push({
        id: "fcreq-seed-1",
        studentId: secondStu.id,
        classId: secondStu.classId,
        sessionId: secondStu.sessionId || sessionId,
        name: `Sibling concession · ${secondStu.name}`,
        category: "Merit / Need Scholarship",
        amountPaise: 300000,
        reason: "Annual merit scholarship recommendation by academic office",
        requestedById: DEMO_CLERK_ID,
        requestedByName: "Sunita Verma",
        submittedAt: dayOffset(-2, refDate),
        status: "Pending",
      });
    }
  }

  // Seed Admission Enquiries & Applications
  if (!db.admissionEnquiries.length && (db.classes || []).length) {
    const clsA = db.classes[0]?.id || "";
    const clsB = db.classes[1]?.id || clsA;
    db.admissionEnquiries = [
      {
        id: "enq-seed-1",
        enquiryNo: "ENQ-2026-001",
        applicantName: "Advik Chauhan",
        guardianName: "Rajeev Chauhan",
        guardianPhone: "9837124590",
        guardianEmail: "rajeev.chauhan@example.in",
        targetClassId: clsA,
        sessionId,
        enquiryDate: dayOffset(-4, refDate),
        followUpDate: dayOffset(2, refDate),
        source: "Walk-in",
        notes: "Requested fee brochure and morning campus visit.",
        status: "Contacted",
        handledBy: "Sunita Verma",
        createdAt: SEEDED_TIMESTAMP,
      },
      {
        id: "enq-seed-2",
        enquiryNo: "ENQ-2026-002",
        applicantName: "Niharika Bansal",
        guardianName: "Meenakshi Bansal",
        guardianPhone: "9897654321",
        guardianEmail: "meenakshi.b@example.in",
        targetClassId: clsB,
        sessionId,
        enquiryDate: dayOffset(-2, refDate),
        followUpDate: refDate,
        source: "Phone",
        notes: "Transferring from Delhi NCR; awaiting TC verification.",
        status: "New",
        handledBy: "Sunita Verma",
        createdAt: SEEDED_TIMESTAMP,
      },
    ];
  }

  if (!db.admissionApplications.length && (db.classes || []).length) {
    const clsA = db.classes[0]?.id || "";
    db.admissionApplications = [
      {
        id: "app-seed-1",
        applicationNo: "APP-2026-001",
        name: "Admission · Advik Chauhan",
        applicantName: "Advik Chauhan",
        dob: "2012-08-14",
        gender: "Male",
        guardianName: "Rajeev Chauhan",
        relationship: "Father",
        phone: "9837124590",
        email: "rajeev.chauhan@example.in",
        address: "18 Shastri Nagar, Baraut",
        targetClassId: clsA,
        sessionId,
        previousSchool: "St. Francis Public School",
        documentChecklist: {
          birthCertificate: true,
          transferCertificate: true,
          photo: true,
          addressProof: true,
        },
        submittedDate: dayOffset(-1, refDate),
        status: "Approved",
        convertedStudentId: "",
        remarks: "Verified all documents; ready for enrolment.",
        createdAt: SEEDED_TIMESTAMP,
      },
      {
        id: "app-seed-2",
        applicationNo: "APP-2026-002",
        name: "Admission · Kavya Tomar",
        applicantName: "Kavya Tomar",
        dob: "2013-02-19",
        gender: "Female",
        guardianName: "Sandeep Tomar",
        relationship: "Father",
        phone: "9719234810",
        email: "sandeep.tomar@example.in",
        address: "42 Nehru Road, Baraut",
        targetClassId: clsA,
        sessionId,
        previousSchool: "Saraswati Vidya Mandir",
        documentChecklist: {
          birthCertificate: true,
          transferCertificate: false,
          photo: true,
          addressProof: true,
        },
        submittedDate: refDate,
        status: "Under Review",
        convertedStudentId: "",
        remarks: "Awaiting Transfer Certificate copy from previous school.",
        createdAt: SEEDED_TIMESTAMP,
      },
    ];
  }

  // Seed Student Document Verification Checklist for first 6 active students
  if (!db.studentDocuments.length && (db.students || []).length) {
    const docTypes = [
      "Birth Certificate",
      "Passport Photograph",
      "Address Proof",
      "Previous Academic Marksheet",
    ];
    db.students.slice(0, 6).forEach((stu, sIdx) => {
      docTypes.forEach((docType, dIdx) => {
        const verified = (sIdx + dIdx) % 3 !== 0;
        db.studentDocuments.push({
          id: `sdoc-${stu.id}-${dIdx}`,
          studentId: stu.id,
          classId: stu.classId,
          documentType: docType,
          fileName: `${stu.admission || stu.id}_${docType.toLowerCase().replace(/\s+/g, "_")}.pdf`,
          referenceNumber: `DOC-${202600 + sIdx * 10 + dIdx}`,
          status: verified ? "Verified" : "Pending",
          verifiedBy: verified ? "Sunita Verma" : "",
          verifiedAt: verified ? dayOffset(-10, refDate) : "",
          notes: verified ? "Original sighted at admission desk" : "Awaiting parent submission",
        });
      });
    });
  }

  // Seed 1 sample issued certificate for audit & export testing
  if (!db.certificateRecords.length && (db.students || []).length) {
    const stu = db.students[0];
    const yearTag = refDate.slice(0, 4);
    db.certificateRecords.push({
      id: "cert-seed-1",
      certificateNumber: `MTA/CERT/${yearTag}/0001`,
      templateId: "cert-tpl-bonafide",
      type: "Bonafide Certificate",
      name: `Bonafide Certificate · ${stu.name}`,
      studentId: stu.id,
      classId: stu.classId,
      sessionId: stu.sessionId || sessionId,
      purpose: "Bank account / passport verification",
      issuedDate: dayOffset(-5, refDate),
      issuedBy: "Sunita Verma",
      status: "Issued",
      isSample: true,
      createdAt: SEEDED_TIMESTAMP,
    });
  }

  // Seed Exam Schedules for existing active exams if empty
  if (!db.examSchedules.length && (db.examinationSubjects || []).length) {
    const seen = new Set();
    db.examinationSubjects.slice(0, 8).forEach((es, idx) => {
      const key = `${es.examId}:${es.classId}:${es.subjectId}`;
      if (seen.has(key)) return;
      seen.add(key);
      const exam = db.examinations?.find((e) => e.id === es.examId);
      const room = db.classes?.find((c) => c.id === es.classId)?.room || `Hall ${idx + 1}`;
      db.examSchedules.push({
        id: `exsch-${es.id}`,
        examId: es.examId,
        classId: es.classId,
        subjectId: es.subjectId,
        sessionId: es.sessionId || sessionId,
        examDate: es.examDate || exam?.startDate || dayOffset(3 + idx, refDate),
        startTime: "09:30",
        endTime: "12:00",
        room,
        invigilatorId: db.teachers?.[idx % Math.max(1, db.teachers.length)]?.id || "",
        instructions: "Carry school ID card and blue/black ballpoint pen.",
        status: "Scheduled",
      });
    });
  }
}

export function ensureClerkSchema(db) {
  if (!db || typeof db !== "object") return db;
  for (const key of CLERK_COLLECTIONS) {
    db[key] ??= [];
  }
  seedClerkDemoData(db);
  db.clerkSchema = 1;
  return db;
}
