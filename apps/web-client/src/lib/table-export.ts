import * as XLSX from "xlsx";

/** Zero-dependency table export helpers (Excel .xlsx / MS Word .doc / CSV / plain text / Markdown / PDF).
 *
 * A table to export is expressed as one or more `ExportSection`s — the Lagna page's
 * pivoted view has one section per anchor block (each with its own rotated header),
 * while the single-day view is a single section. Every serializer below consumes the
 * same `ExportSection[]` so the callers don't repeat formatting logic per format. */

export type ExportSection = {
  /** Optional heading rendered above the section (e.g. a date range). */
  title?: string;
  /** Optional merged/grouped header row ABOVE `headers` (e.g. "Daytime" spanning
   * 6 Rasi columns, "Nighttime" spanning the other 6) — spans must sum to
   * `headers.length`. Rendered as real `colspan` `<th>`s in the HTML-based formats
   * (Word .doc, PDF/print); CSV/TXT/Markdown have no cell-merge concept, so they
   * get a best-effort plain row/line instead of silently dropping the grouping. */
  groupHeaders?: { label: string; span: number }[];
  headers: string[];
  rows: string[][];
  /** Optional column width specifications (e.g. ["8%", "8%", "10%", "6%", "8%", "60%"]) */
  colWidths?: string[];
  /** Optional column text alignment specifications */
  colAlignments?: ("left" | "center" | "right")[];
};

export type ExportFormat = "xlsx" | "doc" | "csv" | "txt" | "md" | "pdf";

/** Trigger a browser download of `content` as `filename` with the given MIME type. */
function downloadBlob(content: string, filename: string, mime: string): void {
  // Excel and some Windows spreadsheet viewers otherwise decode Telugu UTF-8
  // bytes as Windows-1252 and display mojibake (for example, "à°®...").
  const encodedContent = mime === "text/csv" ? `\uFEFF${content}` : content;
  const blob = new Blob([encodedContent], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // revoke on the next tick so the click has definitely been dispatched
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** RFC-4180 CSV field: quote when it contains a comma, quote, or newline. */
function csvField(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** No real cell-merge in CSV/TXT — put the label under the group's first column
 * and leave the rest of its span blank, so the grouping is still visible instead
 * of silently dropping it. */
function groupHeaderCells(groupHeaders: { label: string; span: number }[]): string[] {
  const cells: string[] = [];
  for (const g of groupHeaders) {
    cells.push(g.label, ...Array(Math.max(0, g.span - 1)).fill(""));
  }
  return cells;
}

function toCsv(sections: ExportSection[]): string {
  const lines: string[] = [];
  sections.forEach((s, i) => {
    if (i > 0) lines.push(""); // blank row between sections
    if (s.title) lines.push(csvField(s.title));
    if (s.groupHeaders) lines.push(groupHeaderCells(s.groupHeaders).map(csvField).join(","));
    lines.push(s.headers.map(csvField).join(","));
    for (const row of s.rows) lines.push(row.map(csvField).join(","));
  });
  return lines.join("\r\n");
}

/** Plain text with space-padded columns so it lines up in a monospace viewer. */
function toTxt(sections: ExportSection[]): string {
  const blocks: string[] = [];
  for (const s of sections) {
    const grid = [s.headers, ...s.rows];
    const widths = s.headers.map((_, c) => Math.max(...grid.map((r) => (r[c] ?? "").length)));
    const fmtRow = (r: string[]) => r.map((cell, c) => (cell ?? "").padEnd(widths[c])).join("  ").trimEnd();
    const out: string[] = [];
    if (s.title) out.push(s.title, "");
    if (s.groupHeaders) out.push(fmtRow(groupHeaderCells(s.groupHeaders)));
    out.push(fmtRow(s.headers));
    out.push(widths.map((w) => "-".repeat(w)).join("  "));
    for (const row of s.rows) out.push(fmtRow(row));
    blocks.push(out.join("\n"));
  }
  return blocks.join("\n\n");
}

/** Escape the Markdown table cell delimiter. */
function mdCell(v: string): string {
  return v.replace(/\|/g, "\\|");
}

function toMarkdown(sections: ExportSection[]): string {
  const blocks: string[] = [];
  for (const s of sections) {
    const out: string[] = [];
    if (s.title) out.push(`### ${s.title}`, "");
    // Markdown tables can't merge cells; note the grouping as a line instead of dropping it.
    if (s.groupHeaders) {
      const labels = s.groupHeaders.filter((g) => g.label).map((g) => `**${mdCell(g.label)}**`);
      if (labels.length) out.push(labels.join(" · "), "");
    }
    out.push(`| ${s.headers.map(mdCell).join(" | ")} |`);
    out.push(`| ${s.headers.map(() => "---").join(" | ")} |`);
    for (const row of s.rows) out.push(`| ${row.map(mdCell).join(" | ")} |`);
    blocks.push(out.join("\n"));
  }
  return blocks.join("\n\n");
}

function escapeHtml(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Shared HTML body for the Word (.doc) and PDF (print) exports. */
function toHtmlTables(sections: ExportSection[], title: string): string {
  const tables = sections
    .map((s) => {
      const heading = s.title ? `<h3>${escapeHtml(s.title)}</h3>` : "";
      const groupRow = s.groupHeaders
        ? `<tr>${s.groupHeaders
            .map((g) => `<th colspan="${g.span}" class="grp">${escapeHtml(g.label)}</th>`)
            .join("")}</tr>`
        : "";
      const colGroup = s.colWidths?.length
        ? `<colgroup>${s.colWidths.map((w) => `<col style="width: ${w};" />`).join("")}</colgroup>`
        : "";
      const head = `<tr>${s.headers
        .map((h, i) => {
          const align = s.colAlignments?.[i] ? ` style="text-align: ${s.colAlignments[i]};"` : "";
          return `<th${align}>${escapeHtml(h)}</th>`;
        })
        .join("")}</tr>`;
      const body = s.rows
        .map((r) => {
          const cells = r
            .map((c, i) => {
              const align = s.colAlignments?.[i] ? ` style="text-align: ${s.colAlignments[i]};"` : "";
              const formatted = escapeHtml(c).replace(/\n/g, "<br/>");
              return `<td${align}>${formatted}</td>`;
            })
            .join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");
      return `${heading}<table>${colGroup}<thead>${groupRow}${head}</thead><tbody>${body}</tbody></table>`;
    })
    .join("");
  return title ? `<h1>${escapeHtml(title)}</h1>${tables}` : tables;
}

const HTML_STYLE = `
  body { font-family: 'Noto Serif Telugu', 'Segoe UI', Arial, sans-serif; color: #111; padding: 16px; }
  h1 { font-size: 18px; margin: 0 0 12px; }
  h3 { font-size: 14px; margin: 18px 0 6px; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 12px; font-size: 11px; }
  th, td { border: 1px solid #333; padding: 4px 8px; text-align: left; }
  th { background: #f1f5f9; color: #0f172a; font-weight: bold; }
  th.grp { text-align: center; font-size: 12px; background: #e2e8f0; }
  tr:nth-child(even) td { background: #fafafa; }
`;

/** Generate genuine Microsoft Excel workbook (.xlsx) using SheetJS */
function toXlsx(sections: ExportSection[], baseName: string, title: string): void {
  const wb = XLSX.utils.book_new();

  sections.forEach((s, sectionIdx) => {
    const wsData: string[][] = [];

    // Title / heading
    if (s.title) {
      wsData.push([s.title]);
      wsData.push([]);
    } else if (sectionIdx === 0 && title) {
      wsData.push([title]);
      wsData.push([]);
    }

    // Group headers if present
    if (s.groupHeaders) {
      wsData.push(groupHeaderCells(s.groupHeaders));
    }

    // Column headers
    wsData.push(s.headers);

    // Rows
    for (const row of s.rows) {
      wsData.push(row);
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Calculate column widths
    const colWidths = s.headers.map((_, colIdx) => {
      let maxLen = (s.headers[colIdx] || "").length;
      for (const row of s.rows) {
        const val = row[colIdx] || "";
        if (val.length > maxLen) maxLen = val.length;
      }
      return { wch: Math.min(Math.max(maxLen + 4, 12), 45) };
    });
    ws["!cols"] = colWidths;

    let sheetName = (s.title ? s.title.replace(/[\\/*?:[\]]/g, "").trim().slice(0, 28) : `Sheet${sectionIdx + 1}`) || `Sheet${sectionIdx + 1}`;
    if (wb.SheetNames.includes(sheetName)) {
      sheetName = `${sheetName.slice(0, 24)}_${sectionIdx + 1}`;
    }
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([wbout], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${baseName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Word opens an HTML document served as application/msword and saved as .doc with landscape page setup. */
function toWordDoc(sections: ExportSection[], title: string): string {
  return `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
  <meta charset='utf-8'>
  <title>${escapeHtml(title)}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page Section1 {
      size: 11.0in 8.5in;
      mso-page-orientation: landscape;
      margin: 0.5in 0.5in 0.5in 0.5in;
      mso-header-margin: 0.3in;
      mso-footer-margin: 0.3in;
    }
    div.Section1 { page: Section1; }
    body {
      font-family: 'Noto Serif Telugu', 'Segoe UI', Arial, sans-serif;
      font-size: 9.5pt;
      color: #1a1a1a;
      background: #ffffff;
      padding: 12px;
    }
    h1 {
      font-size: 16pt;
      color: #78350f;
      text-align: center;
      margin: 0 0 10pt 0;
      font-weight: bold;
    }
    h3 {
      font-size: 11pt;
      color: #92400e;
      margin: 12pt 0 4pt 0;
      font-weight: bold;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin-bottom: 12pt;
      font-size: 8.5pt;
    }
    th, td {
      border: 1pt solid #000000;
      padding: 4pt 5pt;
      vertical-align: top;
      white-space: normal;
      word-wrap: break-word;
    }
    th {
      background-color: #f1f5f9;
      color: #000000;
      font-weight: bold;
      border: 1pt solid #000000;
    }
    th.grp {
      text-align: center;
      font-size: 9.5pt;
      background-color: #e2e8f0;
    }
    tr:nth-child(even) td {
      background-color: #ffffff;
    }
  </style>
</head>
<body>
  <div class="Section1">
    ${toHtmlTables(sections, title)}
  </div>
</body>
</html>`;
}

/** No PDF library is bundled; the dependency-free route is to open a print window
 * with the styled tables and let the browser's "Save as PDF" produce the file. */
function printPdf(sections: ExportSection[], title: string): void {
  const w = window.open("", "_blank");
  if (!w) return; // popup blocked
  w.document.write(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${HTML_STYLE}</style></head><body>${toHtmlTables(sections, title)}</body></html>`
  );
  w.document.close();
  w.focus();
  // give the new document a tick to lay out before invoking print
  setTimeout(() => w.print(), 250);
}

/** Serialize + download (or, for PDF, open the print dialog) the given sections. */
export function exportTable(
  format: ExportFormat,
  sections: ExportSection[],
  baseName: string,
  title: string
): void {
  switch (format) {
    case "xlsx":
      return toXlsx(sections, baseName, title);
    case "csv":
      return downloadBlob(toCsv(sections), `${baseName}.csv`, "text/csv");
    case "txt":
      return downloadBlob(toTxt(sections), `${baseName}.txt`, "text/plain");
    case "md":
      return downloadBlob(toMarkdown(sections), `${baseName}.md`, "text/markdown");
    case "doc":
      return downloadBlob(toWordDoc(sections, title), `${baseName}.doc`, "application/msword");
    case "pdf":
      return printPdf(sections, title);
  }
}
