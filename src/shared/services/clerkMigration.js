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
    {
      id: "fcat-tuition",
      name: "Tuition Fee",
      code: "TUI",
      optional: false,
      recurring: true,
      status: "Active",
      description: "Monthly / quarterly academic tuition fee",
    },
    {
      id: "fcat-exam",
      name: "Examination Fee",
      code: "EXM",
      optional: false,
      recurring: false,
      status: "Active",
      description: "Term and board assessment administrative fee",
    },
    {
      id: "fcat-library",
      name: "Library & Labs",
      code: "LIB",
      optional: false,
      recurring: false,
      status: "Active",
      description: "Library, science laboratory & smart-class upkeep",
    },
    {
      id: "fcat-transport",
      name: "Transport Fee",
      code: "TRN",
      optional: true,
      recurring: true,
      status: "Active",
      description: "Optional school bus transport service",
    },
    {
      id: "fcat-admission",
      name: "Admission Fee",
      code: "ADM",
      optional: false,
      recurring: false,
      status: "Active",
      description: "One-time new admission enrolment fee",
    },
    {
      id: "fcat-activity",
      name: "Sports & Co-Curricular",
      code: "ACT",
      optional: true,
      recurring: false,
      status: "Active",
      description: "Annual sports day and club activities",
    },
    {
      id: "fcat-misc",
      name: "Miscellaneous / ID Card",
      code: "MSC",
      optional: true,
      recurring: false,
      status: "Active",
      description: "ID cards, diary and administrative charges",
    },
  ];
}

function buildDefaultCertificateTemplates() {
  return [
    {
      id: "cert-tpl-bonafide",
      type: "Bonafide Certificate",
      code: "BON",
      requiresApproval: false,
      description:
        "Confirms active enrolment and student details at Mother Teresa Academy.",
      bodyTemplate:
        "This is to certify that {{studentName}}, Admission No. {{admissionNo}}, son/daughter of {{guardianName}}, is a bonafide regular student of Class {{className}} for Academic Session {{sessionName}}. Date of Birth as per school register: {{dob}}.",
    },
    {
      id: "cert-tpl-tc",
      type: "Transfer Certificate",
      code: "TC",
      requiresApproval: true,
      description:
        "Formal School Leaving / Transfer Certificate requiring Super Admin clearance.",
      bodyTemplate:
        "This is to certify that {{studentName}} (Admission No. {{admissionNo}}), ward of {{guardianName}}, studied in Class {{className}} during {{sessionName}} and has cleared school dues as recorded. Reason for leaving: {{reason}}.",
    },
    {
      id: "cert-tpl-character",
      type: "Character Certificate",
      code: "CHR",
      requiresApproval: false,
      description:
        "Certifies conduct and academic discipline during study at the school.",
      bodyTemplate:
        "Certified that {{studentName}} (Admission No. {{admissionNo}}), student of Class {{className}} in Session {{sessionName}}, bore a good moral character and conducted themselves responsibly in school activities.",
    },
    {
      id: "cert-tpl-fee",
      type: "Fee Payment Certificate",
      code: "FEE",
      requiresApproval: false,
      description:
        "Consolidated academic year fee payment summary for parent/tax records.",
      bodyTemplate:
        "This certifies that school fees for {{studentName}} (Admission No. {{admissionNo}}, Class {{className}}, Session {{sessionName}}) have been recorded against Student Fee Account #{{accountRef}} as detailed below.",
    },
  ];
}

export function ensureClerkSchema(db) {
  if (!db || typeof db !== "object") return db;
  for (const key of CLERK_COLLECTIONS) {
    db[key] ??= [];
  }
  if (!db.feeCategories.length) {
    db.feeCategories = buildDefaultFeeCategories();
  }
  if (!db.certificateTemplates.length) {
    db.certificateTemplates = buildDefaultCertificateTemplates();
  }
  db.clerkSchema = 1;
  return db;
}
