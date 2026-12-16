"use client";

import { useI18n, type Lang } from "@/lib/i18n";

export function LanguageSwitcher() {
  const { lang, setLang } = useI18n();

  function onChange(newLocale: Lang) {
    setLang(newLocale);
  }

  const btnStyle = (active: boolean): React.CSSProperties => ({
    background: active ? "var(--accent-secondary)" : "transparent",
    color: active ? "#fff" : "rgba(255,255,255,0.7)",
    border: "1px solid var(--glass-border)",
    padding: "0.2rem 0.6rem",
    borderRadius: "4px",
    fontSize: "0.85rem",
    cursor: "pointer",
    transition: "all 0.2s",
  });

  return (
    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
      <button onClick={() => onChange("te")} style={btnStyle(lang === "te")}>
        తెలుగు
      </button>
      <button onClick={() => onChange("te-en")} style={btnStyle(lang === "te-en")}>
        Te-En
      </button>
      <button onClick={() => onChange("en")} style={btnStyle(lang === "en")}>
        EN
      </button>
    </div>
  );
}
