import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { displayDate, today } from "./dates.js";
import { ASSETS } from "../../assets/index.js";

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

function drawSchoolHeader(doc, { settings, subtitle, draft, logoDataUrl }) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // Top accent rule
  doc.setFillColor(20, 40, 60);
  doc.rect(margin, y, pageWidth - margin * 2, 1.5, "F");
  y += 5;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, "PNG", margin, y, 16, 16);
    } catch {
      // ignore if image decoding unsupported
    }
  }

  const textX = logoDataUrl ? margin + 20 : margin;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(settings?.schoolName || "Mother Teresa Academy", textX, y + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(89, 107, 128);
  const addressParts = [
    settings?.address,
    settings?.phone,
    settings?.email,
  ].filter(Boolean);
  if (addressParts.length) {
    doc.text(addressParts.join("  ·  "), textX, y + 11.5);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(37, 99, 235);
  doc.text(subtitle, textX, y + (addressParts.length ? 17 : 12.5));

  if (draft) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(217, 119, 6);
    const badgeW = 46;
    doc.roundedRect(pageWidth - margin - badgeW, y + 1, badgeW, 8, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(146, 64, 14);
    doc.text("DRAFT / PROVISIONAL", pageWidth - margin - badgeW / 2, y + 6.2, {
      align: "center",
    });
  }

  y += 22;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  return y + 5;
}

function renderReportCardPage(
  doc,
  {
    db,
    exam,
    sessionName,
    classLabel,
    studentRow,
    logoDataUrl,
    isDraft,
  },
) {
  const settings = db?.settings || {};
  const examSettings = db?.examinationSettings || {};
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  let y = drawSchoolHeader(doc, {
    settings,
    subtitle: `${exam.name} · Academic Session ${sessionName}`,
    draft: isDraft,
    logoDataUrl,
  });

  // Student metadata card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 24, 2, 2, "FD");

  doc.setFontSize(8.5);
  const col1 = margin + 4;
  const col2 = margin + (pageWidth - margin * 2) * 0.52;

  const metaPairs = [
    ["Student Name", studentRow.studentName || "—", col1, y + 6.5],
    ["Class & Section", classLabel || "—", col2, y + 6.5],
    [
      "Roll Number",
      studentRow.roll != null ? String(studentRow.roll).padStart(2, "0") : "—",
      col1,
      y + 13,
    ],
    ["Admission No.", studentRow.admission || "—", col2, y + 13],
    ["Examination Type", exam.examType || "Examination", col1, y + 19.5],
    [
      "Generated On",
      displayDate(today(), { day: "numeric", month: "short", year: "numeric" }),
      col2,
      y + 19.5,
    ],
  ];

  metaPairs.forEach(([label, val, x, lineY]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(89, 107, 128);
    doc.text(`${label}:`, x, lineY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(String(val), x + 31, lineY);
  });

  y += 29;

  // Subject marks table
  const applicableEntries = studentRow.subjectEntries.filter(
    (se) => se.applicable,
  );
  const hasAnyComponents = applicableEntries.some(
    (se) => se.components && se.components.length > 1,
  );

  const head = hasAnyComponents
    ? [
        [
          "Subject",
          "Components Breakdown",
          "Max Marks",
          "Pass Marks",
          "Obtained",
          "%",
          "Grade",
          "Status",
        ],
      ]
    : [
        [
          "Subject",
          "Max Marks",
          "Pass Marks",
          "Obtained",
          "%",
          "Grade",
          "Status",
        ],
      ];

  const body = applicableEntries.map((se) => {
    const ev = se.evalRes;
    const subjName = se.subject?.name || se.examSubject.subjectId;
    const obtainedStr =
      ev.examStatus === "Absent"
        ? "Absent"
        : ev.examStatus === "Exempt"
          ? "Exempt"
          : ev.complete
            ? String(ev.total)
            : "Pending";
    const pctStr = ev.percentage != null ? `${ev.percentage}%` : "—";
    const statusStr =
      ev.examStatus === "Absent"
        ? "AB"
        : ev.examStatus === "Exempt"
          ? "EX"
          : !ev.complete
            ? "Pending"
            : ev.passed
              ? "Pass"
              : "Fail";

    if (hasAnyComponents) {
      const compText =
        ev.examStatus !== "Present"
          ? ev.examStatus
          : se.components
              .map((c) => {
                const val = se.markRecord?.scores?.[c.id];
                return `${c.name}: ${val != null ? val : "—"}/${c.maxMarks}`;
              })
              .join(", ");
      return [
        subjName,
        compText,
        String(ev.maxMarks),
        String(ev.passingMarks),
        obtainedStr,
        pctStr,
        ev.grade,
        statusStr,
      ];
    }

    return [
      subjName,
      String(ev.maxMarks),
      String(ev.passingMarks),
      obtainedStr,
      pctStr,
      ev.grade,
      statusStr,
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head,
    body,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [20, 40, 60],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "left",
    },
    columnStyles: hasAnyComponents
      ? {
          0: { cellWidth: 34, fontStyle: "bold" },
          1: { cellWidth: 52 },
          2: { halign: "center", cellWidth: 16 },
          3: { halign: "center", cellWidth: 16 },
          4: { halign: "center", cellWidth: 18, fontStyle: "bold" },
          5: { halign: "center", cellWidth: 14 },
          6: { halign: "center", cellWidth: 14 },
          7: { halign: "center", cellWidth: 18 },
        }
      : {
          0: { cellWidth: 56, fontStyle: "bold" },
          1: { halign: "center", cellWidth: 22 },
          2: { halign: "center", cellWidth: 22 },
          3: { halign: "center", cellWidth: 24, fontStyle: "bold" },
          4: { halign: "center", cellWidth: 18 },
          5: { halign: "center", cellWidth: 18 },
          6: { halign: "center", cellWidth: 22 },
        },
  });

  y = (doc.lastAutoTable?.finalY || y + 40) + 8;

  // Overall Summary Box
  if (y > pageHeight - 65) {
    doc.addPage();
    y = 20;
  }

  doc.setFillColor(237, 243, 254);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 22, 2, 2, "FD");

  const cols = [
    [
      "Total Marks",
      studentRow.totalObtained != null
        ? `${studentRow.totalObtained} / ${studentRow.totalMaxMarks}`
        : `Incomplete / ${studentRow.totalMaxMarks}`,
    ],
    [
      "Overall Percentage",
      studentRow.percentage != null ? `${studentRow.percentage}%` : "—",
    ],
    ["Overall Grade", studentRow.grade || "—"],
    [
      "Result Status",
      isDraft && studentRow.resultStatus !== "Incomplete"
        ? `${studentRow.resultStatus} (Provisional)`
        : studentRow.resultStatus,
    ],
  ];
  if (exam.rankingEnabled && studentRow.rank != null) {
    cols.push(["Class Rank", `#${studentRow.rank}`]);
  }

  const colW = (pageWidth - margin * 2) / cols.length;
  cols.forEach(([lbl, val], idx) => {
    const cx = margin + colW * idx + 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(lbl, cx, y + 7.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(String(val), cx, y + 15.5);
  });

  y += 28;

  // Subject remarks if present
  const remarksList = applicableEntries
    .filter((se) => se.markRecord?.remarks)
    .map(
      (se) =>
        `${se.subject?.name || se.examSubject.subjectId}: ${se.markRecord.remarks}`,
    );
  if (remarksList.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text("Remarks:", margin, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(
      remarksList.join("  |  "),
      pageWidth - margin * 2,
    );
    doc.text(wrapped, margin, y + 5);
    y += 6 + wrapped.length * 4;
  }

  if (examSettings.reportCardFooterNote) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(examSettings.reportCardFooterNote, margin, y + 2);
  }

  // Signature area at bottom (blank signature lines only — never fabricated)
  const sigY = pageHeight - 28;
  doc.setDrawColor(148, 163, 184);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  if (examSettings.showClassTeacherSignature !== false) {
    doc.line(margin, sigY, margin + 52, sigY);
    doc.text("Class Teacher Signature", margin, sigY + 5);
  }
  if (examSettings.showPrincipalSignature !== false) {
    doc.line(pageWidth - margin - 52, sigY, pageWidth - margin, sigY);
    doc.text("Principal Signature", pageWidth - margin - 52, sigY + 5);
  }

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${settings?.schoolName || "Mother Teresa Academy"} · Official Examination Record`,
    pageWidth / 2,
    pageHeight - 10,
    { align: "center" },
  );
}

export async function buildStudentReportCardPdf({
  db,
  exam,
  sessionName,
  classLabel,
  studentRow,
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const logoDataUrl = await loadLogoDataUrl();
  const isDraft = !["Finalised", "Published"].includes(exam.resultStatus);
  renderReportCardPage(doc, {
    db,
    exam,
    sessionName,
    classLabel,
    studentRow,
    logoDataUrl,
    isDraft,
  });
  return doc;
}

export async function downloadStudentReportCardPdf(params) {
  const doc = await buildStudentReportCardPdf(params);
  const safeName = (params.studentRow.studentName || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  doc.save(`report-card-${safeName}.pdf`);
  return doc;
}

export async function buildBulkReportCardsPdf({
  db,
  exam,
  sessionName,
  items, // [{ classLabel, studentRow }]
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const logoDataUrl = await loadLogoDataUrl();
  const isDraft = !["Finalised", "Published"].includes(exam.resultStatus);

  items.forEach((item, idx) => {
    if (idx > 0) doc.addPage();
    renderReportCardPage(doc, {
      db,
      exam,
      sessionName,
      classLabel: item.classLabel,
      studentRow: item.studentRow,
      logoDataUrl,
      isDraft,
    });
  });

  return doc;
}

export async function downloadBulkReportCardsPdf(params) {
  const doc = await buildBulkReportCardsPdf(params);
  const safeExam = (params.exam.name || "exam")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  doc.save(`report-cards-${safeExam}.pdf`);
  return doc;
}

export async function buildClassResultSheetPdf({
  db,
  exam,
  sessionName,
  classLabel,
  classResults,
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const logoDataUrl = await loadLogoDataUrl();
  const settings = db?.settings || {};
  const isDraft = !["Finalised", "Published"].includes(exam.resultStatus);
  const margin = 12;

  const y = drawSchoolHeader(doc, {
    settings,
    subtitle: `Consolidated Result Sheet · ${exam.name} · ${classLabel} · Session ${sessionName}`,
    draft: isDraft,
    logoDataUrl,
  });

  const subjectHeaders = classResults.examSubjects.map((es) => {
    const subj = (db.subjects || []).find((s) => s.id === es.subjectId);
    return `${subj?.name || es.subjectId}\n(${es.maxMarks})`;
  });

  const head = [
    [
      "Roll",
      "Student Name",
      "Adm. No.",
      ...subjectHeaders,
      "Total",
      "%",
      "Grade",
      "Status",
      ...(exam.rankingEnabled ? ["Rank"] : []),
    ],
  ];

  const body = classResults.rows.map((row) => {
    const subjCells = row.subjectEntries.map((se) => {
      if (!se.applicable) return "N/A";
      const ev = se.evalRes;
      if (ev.examStatus === "Absent") return "AB";
      if (ev.examStatus === "Exempt") return "EX";
      if (!ev.complete) return "—";
      return String(ev.total);
    });
    return [
      String(row.roll).padStart(2, "0"),
      row.studentName,
      row.admission || "—",
      ...subjCells,
      row.totalObtained != null
        ? `${row.totalObtained}/${row.totalMaxMarks}`
        : `—/${row.totalMaxMarks}`,
      row.percentage != null ? `${row.percentage}%` : "—",
      row.grade,
      row.resultStatus,
      ...(exam.rankingEnabled
        ? [row.rank != null ? `#${row.rank}` : "—"]
        : []),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    head,
    body,
    showHead: "everyPage",
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [20, 40, 60],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 11 },
      1: { fontStyle: "bold", cellWidth: 38 },
      2: { cellWidth: 20 },
    },
    didDrawPage: (data) => {
      const pageCount = doc.internal.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      const pageWidth = doc.internal.pageSize.getWidth();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Summary: ${classResults.summary.totalStudents} Students · Pass: ${classResults.summary.passedCount} · Fail: ${classResults.summary.failedCount} · Absent: ${classResults.summary.absentCount} · Incomplete: ${classResults.summary.incompleteCount}${classResults.summary.averagePercentage != null ? ` · Avg: ${classResults.summary.averagePercentage}%` : ""}`,
        margin,
        pageHeight - 8,
      );
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - margin,
        pageHeight - 8,
        { align: "right" },
      );
    },
  });

  return doc;
}

export async function downloadClassResultSheetPdf(params) {
  const doc = await buildClassResultSheetPdf(params);
  const safe = `${params.exam.name}-${params.classLabel}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  doc.save(`class-results-${safe}.pdf`);
  return doc;
}
