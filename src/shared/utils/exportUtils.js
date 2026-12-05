function escapeCsvCell(value) {
  let str = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+@\-\t\r]/.test(str)) str = "'"+str;
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function exportToCsv(filename, headers, rows) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerBlobDownload(blob, filename.endsWith(".csv") ? filename : filename + ".csv");
}

function escapePdfText(text) {
  return String(text)
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * Generates a valid single- or multi-page PDF-1.4 document with Helvetica text
 * lines and an optional diagonal/header watermark, with zero external deps.
 */
export function buildPdfBlob({ title, subtitle = "", watermark = "", lines = [] }) {
  const linesPerPage = 44;
  const pages = [];
  const allLines = [
    ...(watermark ? [`[ ${watermark.toUpperCase()} ]`, ""] : []),
    title,
    ...(subtitle ? [subtitle] : []),
    "-".repeat(76),
    ...lines,
  ];
  for (let i = 0; i < allLines.length; i += linesPerPage) {
    pages.push(allLines.slice(i, i + linesPerPage));
  }
  if (!pages.length) pages.push([title || "Document"]);

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const fontId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  );
  const pageIds = [];
  const pagesPlaceholderIdx = objects.length;
  objects.push(""); // placeholder for /Pages

  pages.forEach((pageLines, pageIndex) => {
    const streamCmds = ["BT", "/F2 13 Tf", "48 770 Td"];
    pageLines.forEach((rawLine, idx) => {
      const text = escapePdfText(rawLine);
      if (idx === 0 && watermark && pageIndex === 0) {
        streamCmds.push(`/F2 10 Tf (${text}) Tj 0 -18 Td`);
      } else if (idx === (watermark && pageIndex === 0 ? 2 : 0)) {
        streamCmds.push(`/F2 14 Tf (${text}) Tj 0 -18 Td`);
      } else {
        streamCmds.push(`/F1 10 Tf (${text}) Tj 0 -15 Td`);
      }
    });
    streamCmds.push("ET");
    const stream = streamCmds.join("\n");
    const contentId = addObj(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesPlaceholderIdx + 1} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  });

  objects[pagesPlaceholderIdx] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const catalogId = addObj(
    `<< /Type /Catalog /Pages ${pagesPlaceholderIdx + 1} 0 R >>`,
  );

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadPdfDocument(filename, options) {
  const blob = buildPdfBlob(options);
  triggerBlobDownload(
    blob,
    filename.endsWith(".pdf") ? filename : filename + ".pdf",
  );
  return blob;
}

export function triggerBlobDownload(blob, filename) {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
