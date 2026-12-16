"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "@/lib/i18n";
import { exportTable, type ExportFormat, type ExportSection } from "@/lib/table-export";

/** A "Download ▾" button that opens a format picker (Excel / MS Word / CSV / PDF / Text / Markdown).
 * Picking a format serializes `sections` and downloads it. */
export function DownloadMenu({
  getSections,
  getTraditionalSections,
  baseName,
  title,
  label,
}: {
  getSections: () => ExportSection[];
  getTraditionalSections?: () => ExportSection[];
  baseName: string;
  title: string;
  label?: string;
}) {
  const t = useTranslations("Data.download");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  type MenuItem = {
    id: string;
    format: ExportFormat;
    icon: string;
    label: string;
    useTraditional?: boolean;
  };

  function choose(item: MenuItem) {
    setOpen(false);
    const sections = item.useTraditional && getTraditionalSections
      ? getTraditionalSections()
      : getSections();
    if (sections.length === 0) return;
    const finalBaseName = item.useTraditional ? `${baseName}-traditional` : baseName;
    exportTable(item.format, sections, finalBaseName, title);
  }

  const menuItems: MenuItem[] = getTraditionalSections
    ? [
        {
          id: "doc-traditional",
          format: "doc",
          icon: "📝",
          label: t("docTraditional") !== "docTraditional" ? t("docTraditional") : "వర్డ్ (.docx) - సాంప్రదాయ పంచాంగ పద్ధతి",
          useTraditional: true,
        },
        {
          id: "doc-full",
          format: "doc",
          icon: "📋",
          label: t("docFull") !== "docFull" ? t("docFull") : "వర్డ్ (.docx) - పూర్తి 20 కాలమ్‌ల పట్టిక",
          useTraditional: false,
        },
        {
          id: "pdf-traditional",
          format: "pdf",
          icon: "🖨️",
          label: t("pdfTraditional") !== "pdfTraditional" ? t("pdfTraditional") : "పిడిఎఫ్ / ప్రింట్ - సాంప్రదాయ పంచాంగం",
          useTraditional: true,
        },
        {
          id: "xlsx",
          format: "xlsx",
          icon: "📊",
          label: t("xlsx") !== "xlsx" ? t("xlsx") : "ఎక్సెల్ (.xlsx)",
          useTraditional: false,
        },
        {
          id: "csv",
          format: "csv",
          icon: "📄",
          label: t("csv") !== "csv" ? t("csv") : "CSV (.csv)",
          useTraditional: false,
        },
        {
          id: "txt",
          format: "txt",
          icon: "📑",
          label: t("txt") !== "txt" ? t("txt") : "టెక్స్ట్ (.txt)",
          useTraditional: true,
        },
        {
          id: "md",
          format: "md",
          icon: "📋",
          label: t("md") !== "md" ? t("md") : "మార్క్‌డౌన్ (.md)",
          useTraditional: false,
        },
      ]
    : [
        { id: "xlsx", format: "xlsx", icon: "📊", label: t("xlsx") },
        { id: "doc", format: "doc", icon: "📝", label: t("doc") },
        { id: "csv", format: "csv", icon: "📄", label: t("csv") },
        { id: "pdf", format: "pdf", icon: "🖨️", label: t("pdf") },
        { id: "txt", format: "txt", icon: "📑", label: t("txt") },
        { id: "md", format: "md", icon: "📋", label: t("md") },
      ];

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block", zIndex: open ? 100 : "auto" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="date-picker"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.45rem",
          background: "var(--accent-secondary, #2563eb)",
          color: "#fff",
          borderColor: "var(--accent-secondary, #2563eb)",
          padding: "0.45rem 0.95rem",
          borderRadius: "6px",
          fontSize: "0.82rem",
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        <span aria-hidden style={{ fontSize: "0.95rem" }}>📥</span>
        <span>{label || (t("button") === "button" ? "డౌన్‌లోడ్" : t("button"))}</span>
        <span aria-hidden style={{ fontSize: "0.7rem", opacity: 0.85 }}>▾</span>
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 6px)",
            minWidth: "285px",
            maxWidth: "92vw",
            background: "var(--pg-surface, #ffffff)",
            border: "1px solid var(--pg-border, rgba(0,0,0,0.18))",
            borderRadius: "8px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.25)",
            zIndex: 9999,
            overflowY: "auto",
            maxHeight: "80vh",
            padding: "0.35rem 0",
          }}
        >
          {menuItems.map((item, idx) => (
            <div key={item.id}>
              {idx === 2 && (
                <div
                  style={{
                    height: "1px",
                    background: "var(--pg-border, rgba(0,0,0,0.1))",
                    margin: "0.3rem 0.5rem",
                  }}
                />
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => choose(item)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.65rem",
                  width: "100%",
                  textAlign: "left",
                  background: "transparent",
                  color: "var(--pg-text, #1e293b)",
                  border: "none",
                  padding: "0.55rem 0.95rem",
                  fontSize: "0.84rem",
                  fontWeight: 500,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span aria-hidden style={{ fontSize: "1.1rem" }}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
