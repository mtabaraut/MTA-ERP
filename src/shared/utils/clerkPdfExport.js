import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { ASSETS } from "../../assets/index.js";
import { displayDate, today } from "./dates.js";
import { formatINRAscii } from "./moneyUtils.js";
import { computeStudentFeeAccount } from "../services/clerkFeeService.js";

async function loadLogoDataUrl() {
  if (typeof window === "undefined" || typeof fetch !== "function") return null;
  try {
    const res = await fetch(ASSETS.crest);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result || null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function classNameFor(db, classId) {
  const cls = (db.classes || []).find((c) => c.id === classId);
  if (!cls) return "—";
  const sec = (db.sections || []).find((s) => s.id === cls.sectionId)?.name;
  return sec ? `${cls.name} (${sec})` : cls.name;
}

function drawHeader(doc, { settings, title, subtitle = "", badge = "", logoDataUrl }) {
  const pw = doc.internal.pageSize.getWidth();
  const m = 14;
  let y = 12;

  doc.setFillColor(20, 40, 60);
  doc.rect(m, y, pw - m * 2, 1.4, "F");
  y += 5;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, "PNG", m, y, 14, 14);
    } catch {
      // skip logo if unsupported
    }
  }
  const tx = logoDataUrl ? m + 18 : m;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(settings?.schoolName || "Mother Teresa Academy", tx, y + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 102, 118);
  doc.text("Baraut, Baghpat · School Administration & Accounts Office", tx, y + 10);

  if (badge) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(180, 83, 9);
    doc.text(badge.toUpperCase(), pw - m, y + 5, { align: "right" });
  }

  y += 17;
  doc.setDrawColor(218, 224, 232);
  doc.line(m, y, pw - m, y);
  y += 6;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(title, m, y);

  if (subtitle) {
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(80, 92, 108);
    doc.text(subtitle, m, y);
  }
  return y + 6;
}

function drawSampleFooter(doc, label = "Sample / Prototype Document") {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(115, 125, 140);
    doc.text(`${label} · Generated ${today()}`, 14, ph - 8);
    doc.text(`Page ${i} of ${pages}`, pw - 14, ph - 8, { align: "right" });
  }
}

function outputPdf(doc, fileName, save = true) {
  if (save && typeof document !== "undefined") {
    doc.save(fileName);
  }
  return { fileName, blob: doc.output("blob"), doc };
}

export async function generateFeeReceiptPdf({
  db,
  receiptId,
  layout = "a4",
  copyType = "Original Copy",
  save = true,
}) {
  const receipt = (db.feeReceipts || []).find((r) => r.id === receiptId);
  if (!receipt) throw Error("Fee receipt not found.");
  const payment = (db.feePayments || []).find((p) => p.id === receipt.paymentId);
  const student = (db.students || []).find((s) => s.id === receipt.studentId);
  const sessionName =
    (db.academicSessions || []).find((s) => s.id === receipt.sessionId)?.name ||
    "—";
  const account = student
    ? computeStudentFeeAccount(db, student.id, { sessionId: receipt.sessionId })
    : null;
  const allocations = (db.paymentAllocations || []).filter(
    (a) => a.paymentId === receipt.paymentId,
  );

  const logoDataUrl = await loadLogoDataUrl();
  const isCompact = layout === "compact";
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: isCompact ? [148, 210] : "a4",
  });

  let y = drawHeader(doc, {
    settings: db.settings,
    title: `FEE PAYMENT RECEIPT (${copyType})`,
    subtitle: `Receipt No: ${receipt.receiptNumber}   |   Session: ${sessionName}`,
    badge:
      receipt.status === "Cancelled"
        ? "CANCELLED RECEIPT"
        : "PROTOTYPE RECEIPT",
    logoDataUrl,
  });

  const m = 14;
  const metaRows = [
    ["Student Name", student?.name || "—", "Receipt Date", displayDate(receipt.issuedAt)],
    ["Admission No", student?.admission || "—", "Payment Mode", receipt.mode || "—"],
    [
      "Class & Section",
      classNameFor(db, receipt.classId || student?.classId),
      "Transaction Ref",
      payment?.referenceNumber || "Counter Cash",
    ],
    [
      "Guardian",
      student?.guardianName || student?.fatherName || "—",
      "Status",
      receipt.status === "Cancelled" ? "CANCELLED" : "PAID",
    ],
  ];

  autoTable(doc, {
    startY: y,
    theme: "grid",
    margin: { left: m, right: m },
    styles: { fontSize: isCompact ? 8 : 9, cellPadding: 2.3 },
    body: metaRows,
    columnStyles: {
      0: { fontStyle: "bold", fillColor: [245, 247, 250], cellWidth: 28 },
      2: { fontStyle: "bold", fillColor: [245, 247, 250], cellWidth: 28 },
    },
  });

  y = doc.lastAutoTable.finalY + 5;

  const allocRows = allocations.length
    ? allocations.map((alloc, i) => {
        const inst = (db.feeInstalments || []).find(
          (x) => x.id === alloc.instalmentId,
        );
        return [
          String(i + 1),
          inst?.label || "School Tuition & Academic Fees",
          inst?.dueDate ? displayDate(inst.dueDate) : "—",
          formatINRAscii(alloc.amountPaise),
        ];
      })
    : [
        [
          "1",
          payment?.remarks || "School Fee Payment",
          displayDate(receipt.issuedAt),
          formatINRAscii(receipt.amountPaise),
        ],
      ];

  autoTable(doc, {
    startY: y,
    margin: { left: m, right: m },
    head: [["#", "Fee Description / Instalment", "Due Date", "Amount Paid"]],
    body: allocRows,
    foot: [["", "", "Total Received", formatINRAscii(receipt.amountPaise)]],
    styles: { fontSize: isCompact ? 8 : 9, cellPadding: 2.5 },
    headStyles: { fillColor: [20, 40, 60] },
    footStyles: { fillColor: [236, 243, 248], textColor: [15, 23, 42], fontStyle: "bold" },
    columnStyles: { 3: { halign: "right" } },
  });

  y = doc.lastAutoTable.finalY + 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(50, 62, 78);
  if (account) {
    doc.text(
      `Remaining Session Balance after transactions: ${formatINRAscii(account.balancePaise)}`,
      m,
      y,
    );
    y += 5;
  }
  doc.text(`Recorded by: ${receipt.issuedBy || "Office Clerk"}`, m, y);
  y += 8;
  doc.setFontSize(8);
  doc.setTextColor(120, 128, 140);
  doc.text(
    "Note: Prototype computer-generated sample receipt. Does not carry a digital or legal signature.",
    m,
    y,
  );

  drawSampleFooter(doc, "Sample Fee Receipt · Prototype School ERP");
  const safeNo = String(receipt.receiptNumber || receipt.id).replace(/\//g, "-");
  return outputPdf(doc, `receipt-${safeNo}.pdf`, save);
}

export async function generateFeeStatementPdf({
  db,
  account,
  classLabelText,
  sessionName,
  save = true,
}) {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const stu = account.student;
  let y = drawHeader(doc, {
    settings: db.settings,
    title: "STUDENT FEE LEDGER & STATEMENT",
    subtitle: `${stu.name} (${stu.admission}) · ${classLabelText} · Session ${sessionName}`,
    badge: "SAMPLE STATEMENT",
    logoDataUrl,
  });

  const m = 14;
  autoTable(doc, {
    startY: y,
    margin: { left: m, right: m },
    head: [["Summary Metric", "Amount"]],
    body: [
      ["Total Assessed Fees (incl. late fees)", formatINRAscii(account.totalAssessedPaise)],
      ["Approved Concessions", formatINRAscii(account.approvedConcessionPaise)],
      ["Net Payments Collected", formatINRAscii(account.netCollectedPaise)],
      ["Approved Refunds / Reversals", formatINRAscii(account.approvedRefundPaise)],
      ["Current Net Balance", formatINRAscii(account.balancePaise)],
    ],
    headStyles: { fillColor: [20, 40, 60] },
    columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
  });

  y = doc.lastAutoTable.finalY + 7;
  autoTable(doc, {
    startY: y,
    margin: { left: m, right: m },
    head: [["Date", "Receipt No", "Mode", "Status", "Amount"]],
    body: account.payments.length
      ? account.payments.map((p) => [
          displayDate(p.paymentDate),
          p.receiptNumber || "—",
          p.mode,
          p.status,
          formatINRAscii(p.amountPaise),
        ])
      : [["—", "No payments recorded yet", "—", "—", formatINRAscii(0)]],
    headStyles: { fillColor: [30, 58, 95] },
    columnStyles: { 4: { halign: "right" } },
  });

  drawSampleFooter(doc, "Sample Fee Statement");
  return outputPdf(doc, `fee-statement-${stu.admission || stu.id}.pdf`, save);
}

export async function generateFeeReportPdf({
  db,
  title,
  subtitle = "",
  headers = [],
  rows = [],
  summaryLines = [],
  save = true,
}) {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({
    orientation: headers.length > 5 ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });
  let y = drawHeader(doc, {
    settings: db.settings,
    title,
    subtitle,
    badge: "ADMIN REPORT",
    logoDataUrl,
  });

  const m = 14;
  if (summaryLines.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(40, 50, 65);
    for (const line of summaryLines) {
      doc.text(line, m, y);
      y += 5;
    }
    y += 2;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: m, right: m },
    head: [headers],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 2.4 },
    headStyles: { fillColor: [20, 40, 60] },
  });

  drawSampleFooter(doc, "School Administrative Report");
  const slug = String(title || "report")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return outputPdf(doc, `${slug}.pdf`, save);
}

export async function generateExamDateSheetPdf({ db, exam, scheduleRows = [], save = true }) {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const sessionName =
    (db.academicSessions || []).find(
      (s) => s.id === (exam?.academicSessionId || exam?.sessionId),
    )?.name || "";

  let y = drawHeader(doc, {
    settings: db.settings,
    title: `EXAMINATION DATE SHEET · ${exam?.name || "Examination"}`,
    subtitle: `${exam?.examType || "Term Exam"} · Session ${sessionName}`,
    badge: "OFFICIAL SCHEDULE",
    logoDataUrl,
  });

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [["Date", "Timing", "Class & Section", "Subject", "Room / Hall", "Invigilator", "Instructions"]],
    body: scheduleRows.map((row) => [
      displayDate(row.examDate),
      `${row.startTime} – ${row.endTime}`,
      classNameFor(db, row.classId),
      (db.subjects || []).find((s) => s.id === row.subjectId)?.name || row.subjectId,
      row.room || "—",
      (db.teachers || []).find((t) => t.id === row.invigilatorId)?.name || "Assigned Desk",
      row.instructions || "Standard exam guidelines",
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.6 },
    headStyles: { fillColor: [20, 40, 60] },
  });

  drawSampleFooter(doc, "Mother Teresa Academy · Date Sheet");
  return outputPdf(
    doc,
    `date-sheet-${String(exam?.name || "exam").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`,
    save,
  );
}

export async function generateCertificatePdf({
  db,
  certificate,
  student,
  template,
  classLabelText,
  sessionName,
  save = true,
}) {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pw = doc.internal.pageSize.getWidth();
  const m = 18;

  // Decorative outer border
  doc.setDrawColor(20, 40, 60);
  doc.setLineWidth(0.8);
  doc.rect(10, 10, pw - 20, 277);
  doc.setDrawColor(190, 150, 90);
  doc.setLineWidth(0.35);
  doc.rect(12.5, 12.5, pw - 25, 272);

  let y = drawHeader(doc, {
    settings: db.settings,
    title: String(certificate.type || "SCHOOL CERTIFICATE").toUpperCase(),
    subtitle: `Certificate No: ${certificate.certificateNumber || "PENDING APPROVAL"}   |   Date: ${displayDate(certificate.issuedDate || today())}`,
    badge: "SAMPLE CERTIFICATE",
    logoDataUrl,
  });

  y += 8;
  const guardianName =
    student?.guardianName || student?.fatherName || student?.motherName || "Parent / Guardian";
  const rawBody =
    template?.bodyTemplate ||
    "This is to certify that {{studentName}} ({{admissionNo}}) of Class {{className}} for Session {{sessionName}} is recorded on the school rolls.";
  const interpolated = rawBody
    .replaceAll("{{studentName}}", student?.name || "—")
    .replaceAll("{{admissionNo}}", student?.admission || "—")
    .replaceAll("{{guardianName}}", guardianName)
    .replaceAll("{{className}}", classLabelText || "—")
    .replaceAll("{{sessionName}}", sessionName || "—")
    .replaceAll("{{dob}}", student?.dob ? displayDate(student.dob) : "As per admission register")
    .replaceAll("{{reason}}", certificate.reason || certificate.purpose || "Parent request")
    .replaceAll("{{accountRef}}", student?.admission || student?.id || "—");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11.5);
  doc.setTextColor(25, 35, 50);
  const lines = doc.splitTextToSize(interpolated, pw - m * 2);
  doc.text(lines, m, y);
  y += lines.length * 6.8 + 10;

  autoTable(doc, {
    startY: y,
    margin: { left: m, right: m },
    theme: "grid",
    styles: { fontSize: 9.5, cellPadding: 3 },
    body: [
      ["Student Full Name", student?.name || "—"],
      ["Admission Number", student?.admission || "—"],
      ["Class & Section", classLabelText || "—"],
      ["Academic Session", sessionName || "—"],
      ["Purpose / Remarks", certificate.purpose || "—"],
      ["Status", certificate.status || "Issued"],
    ],
    columnStyles: {
      0: { fontStyle: "bold", fillColor: [245, 247, 250], cellWidth: 54 },
    },
  });

  y = doc.lastAutoTable.finalY + 26;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(40, 50, 65);
  doc.text("Prepared by (Office Clerk)", m, y);
  doc.text("Principal / Authorised Signatory", pw - m, y, { align: "right" });
  doc.line(m, y - 4, m + 55, y - 4);
  doc.line(pw - m - 58, y - 4, pw - m, y - 4);

  doc.setFontSize(8);
  doc.setTextColor(130, 138, 150);
  doc.text(
    "PROTOTYPE / SAMPLE CERTIFICATE — No digital seal or handwritten signature embedded.",
    pw / 2,
    272,
    { align: "center" },
  );

  drawSampleFooter(doc, "Sample Certificate · Mother Teresa Academy");
  const safeNum = String(certificate.certificateNumber || certificate.id).replace(/\//g, "-");
  return outputPdf(doc, `certificate-${safeNum}.pdf`, save);
}

export async function generateIdCardsPdf({
  db,
  entities = [],
  kind = "Student",
  sessionName = "",
  save = true,
}) {
  if (!entities.length) throw Error("Select at least one person to generate ID cards.");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const cardW = 86;
  const cardH = 54;
  const gapX = 12;
  const gapY = 14;
  const marginX = 13;
  const marginY = 18;
  const perPage = 8; // 2 cols x 4 rows cleanly fits A4!

  entities.forEach((person, idx) => {
    if (idx > 0 && idx % perPage === 0) doc.addPage();
    const slot = idx % perPage;
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    // Card frame & header band
    doc.setDrawColor(195, 204, 218);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, "FD");
    doc.setFillColor(20, 40, 60);
    doc.rect(x, y, cardW, 11.5, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(db.settings?.schoolName || "Mother Teresa Academy", x + 4, y + 5.2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.text(
      `${kind.toUpperCase()} IDENTITY CARD · ${sessionName || "2026-27"}`,
      x + 4,
      y + 9.2,
    );

    // Avatar box placeholder
    doc.setFillColor(238, 242, 247);
    doc.roundedRect(x + 4, y + 15, 18, 22, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(20, 40, 60);
    const initials = String(person.name || "MT")
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
    doc.text(initials, x + 13, y + 27.5, { align: "center" });

    // Details
    const tx = x + 25.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(person.name || "—").slice(0, 26), tx, y + 18.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(65, 76, 92);
    if (kind === "Student") {
      doc.text(`Adm No: ${person.admission || "—"}   Roll: ${person.roll || "—"}`, tx, y + 23.5);
      doc.text(`Class: ${classNameFor(db, person.classId)}`, tx, y + 28);
      doc.text(`Guardian: ${String(person.guardianName || person.fatherName || "—").slice(0, 22)}`, tx, y + 32.5);
      doc.text(`Contact: ${person.phone || "—"}`, tx, y + 37);
    } else {
      doc.text(`Emp ID: ${person.employeeId || "—"}`, tx, y + 23.5);
      doc.text(`Role: ${person.designation || kind}`, tx, y + 28);
      doc.text(`Dept: ${person.department || "Academics"}`, tx, y + 32.5);
      doc.text(`Contact: ${person.phone || "—"}`, tx, y + 37);
    }

    doc.setDrawColor(230, 234, 240);
    doc.line(x + 4, y + 43, x + cardW - 4, y + 43);
    doc.setFontSize(6.5);
    doc.setTextColor(115, 125, 140);
    doc.text("Valid for Academic Session · Prototype ID Card", x + 4, y + 48.5);
  });

  drawSampleFooter(doc, `Printable ${kind} ID Cards (${entities.length})`);
  return outputPdf(
    doc,
    `${kind.toLowerCase()}-id-cards-${entities.length}.pdf`,
    save,
  );
}
