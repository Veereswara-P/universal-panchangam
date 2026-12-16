import re

path = 'apps/web-client/src/app/panchang-table/page.tsx'
with open(path, 'r', encoding='utf-8') as f:
    text = f.read()

# 1. Update cells array
old_cells_start = '''                  const cells: React.ReactNode[] = [
                    formatTime12h(data.sunrise),
                    formatTime12h(data.sunset),
                    formatEnglishDateCell(data.english_date ?? queryDate, te),'''

new_cells_start = '''                  const cells: React.ReactNode[] = [
                    formatSunriseSunset(data.sunrise, false, cellFormats, te),
                    formatSunriseSunset(data.sunset, true, cellFormats, te),
                    formatEnglishDateCell(data.english_date ?? queryDate, cellFormats.dateFormat, te),'''

assert old_cells_start in text, "old_cells_start not found"
text = text.replace(old_cells_start, new_cells_start, 1)

old_anga_cells = '''                    data.shaka_day,
                    formatGrahaPravesham(data, grahaScope, selectedPlanets, queryDate, translatePlanet),
                    dn("vara", data.vara) || data.vara,
                    formatTnyList(data.tithis, "tithi_name", (v) => dn("tithi", v), tradEng),
                    formatTnyList(data.nakshatras, "nakshatra_name", (v) => dn("nakshatra", v), tradEng),
                    formatTnyList(data.yogas, "yoga_name", (v) => dn("yoga", v), tradEng),
                    formatKaranaList(data, (v) => dn("karana", v)),
                    formatAuspiciousList(data, "varjyam"),
                    formatAuspiciousList(data, "amrita"),
                    data.durmuhurthams?.length ? data.durmuhurthams.join(", ") : "—",
                    data.inauspicious_periods?.rahu_kalam && data.inauspicious_periods.rahu_kalam !== "N/A"
                      ? data.inauspicious_periods.rahu_kalam
                      : "—",
                    data.inauspicious_periods?.yamaganda && data.inauspicious_periods.yamaganda !== "N/A"
                      ? data.inauspicious_periods.yamaganda
                      : "—",
                    data.inauspicious_periods?.gulika_kalam && data.inauspicious_periods.gulika_kalam !== "N/A"
                      ? data.inauspicious_periods.gulika_kalam
                      : "—",'''

new_anga_cells = '''                    data.shaka_day != null ? toTeluguDigits(data.shaka_day, cellFormats.numerals === "english") : "—",
                    formatGrahaPravesham(data, grahaScope, selectedPlanets, queryDate, translatePlanet),
                    dn("vara", data.vara) || data.vara,
                    formatTnyList(data.tithis, "tithi_name", (v) => dn("tithi", v), cellFormats, te),
                    formatTnyList(data.nakshatras, "nakshatra_name", (v) => dn("nakshatra", v), cellFormats, te),
                    formatTnyList(data.yogas, "yoga_name", (v) => dn("yoga", v), cellFormats, te),
                    formatKaranaList(data, (v) => dn("karana", v), cellFormats, te),
                    formatAuspiciousList(data, "varjyam", cellFormats, te),
                    formatAuspiciousList(data, "amrita", cellFormats, te),
                    data.durmuhurthams?.length
                      ? data.durmuhurthams.map((d) => formatInauspiciousRange(d, cellFormats, te)).join(", ")
                      : "—",
                    formatInauspiciousRange(data.inauspicious_periods?.rahu_kalam, cellFormats, te),
                    formatInauspiciousRange(data.inauspicious_periods?.yamaganda, cellFormats, te),
                    formatInauspiciousRange(data.inauspicious_periods?.gulika_kalam, cellFormats, te),'''

assert old_anga_cells in text, "old_anga_cells not found"
text = text.replace(old_anga_cells, new_anga_cells, 1)

old_dina_cell = '''                    (() => {
                      if (!data.dina_pramanam) return "—";
                      
                      let hours = 0;
                      if (typeof data.dina_pramanam === "string") {
                        const m = data.dina_pramanam.match(/([\\d.]+)\\s*hours/);
                        if (!m) return data.dina_pramanam;
                        hours = parseFloat(m[1]!);
                      } else {
                        hours = data.dina_pramanam.hours;
                      }

                      if (dinaPramanamMode === "gadiyalu") {
                        const ghatis = hours * 2.5;
                        return toTeluguGhatiDigits(ghatis.toFixed(2), tradEng);
                      } else {
                        return hours.toFixed(2);
                      }
                    })(),'''

new_dina_cell = '''                    formatDinaPramanamValue(data, cellFormats, te),'''

assert old_dina_cell in text, "old_dina_cell not found"
text = text.replace(old_dina_cell, new_dina_cell, 1)

# 2. Insert the Cell Format Section in the filter modal
modal_target = '''              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span className="data-label">{t("filterModal.bhukti")}</span>'''

modal_replacement = '''              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {/* ── Cell Format Styles Section ── */}
                <div style={{ padding: "0.85rem", background: "var(--pg-surface-3, rgba(255,255,255,0.03))", border: "1px solid var(--pg-border-soft)", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                    <strong style={{ fontSize: "0.92rem", color: "var(--pg-text)" }}>
                      🎨 {t("filterModal.cellFormatTitle")}
                    </strong>
                    <span style={{ fontSize: "0.75rem", opacity: 0.7 }}>
                      Excel / Word Style Cell Formatting
                    </span>
                  </div>

                  {/* Quick Presets */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                    <span className="data-label" style={{ fontSize: "0.75rem" }}>{t("filterModal.presetsLabel")}</span>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                      <button
                        type="button"
                        className="date-picker"
                        onClick={() => {
                          setDraftCellFormats((prev) => ({
                            ...prev,
                            angaFormat: "traditional",
                            karanaFormat: "traditional",
                            sunriseFormat: "telugu",
                            inauspiciousFormat: "telugu_range",
                            dinaPramanamFormat: "ghatis_hyphen",
                            numerals: "telugu",
                          }));
                        }}
                        style={{
                          padding: "0.35rem 0.65rem",
                          fontSize: "0.78rem",
                          fontWeight: draftCellFormats.angaFormat === "traditional" ? 700 : 500,
                          borderColor: draftCellFormats.angaFormat === "traditional" ? "var(--accent-secondary)" : "var(--glass-border)",
                          background: draftCellFormats.angaFormat === "traditional" ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                        }}
                      >
                        🌟 {t("filterModal.presetTraditional")}
                      </button>

                      <button
                        type="button"
                        className="date-picker"
                        onClick={() => {
                          setDraftCellFormats((prev) => ({
                            ...prev,
                            angaFormat: "standard",
                            karanaFormat: "clock12",
                            sunriseFormat: "clock12",
                            inauspiciousFormat: "clock12",
                            dinaPramanamFormat: "ghatis_decimal",
                            numerals: "telugu",
                          }));
                        }}
                        style={{
                          padding: "0.35rem 0.65rem",
                          fontSize: "0.78rem",
                          fontWeight: draftCellFormats.angaFormat === "standard" ? 700 : 500,
                          borderColor: draftCellFormats.angaFormat === "standard" ? "var(--accent-secondary)" : "var(--glass-border)",
                          background: draftCellFormats.angaFormat === "standard" ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                        }}
                      >
                        {t("filterModal.presetStandard")}
                      </button>

                      <button
                        type="button"
                        className="date-picker"
                        onClick={() => {
                          setDraftCellFormats((prev) => ({
                            ...prev,
                            angaFormat: "clock",
                            karanaFormat: "clock12",
                            sunriseFormat: "clock12",
                            inauspiciousFormat: "clock12",
                            dinaPramanamFormat: "hours_min",
                            numerals: "english",
                          }));
                        }}
                        style={{
                          padding: "0.35rem 0.65rem",
                          fontSize: "0.78rem",
                          fontWeight: draftCellFormats.angaFormat === "clock" ? 700 : 500,
                          borderColor: draftCellFormats.angaFormat === "clock" ? "var(--accent-secondary)" : "var(--glass-border)",
                          background: draftCellFormats.angaFormat === "clock" ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                        }}
                      >
                        ⏰ {t("filterModal.presetClock")}
                      </button>

                      <button
                        type="button"
                        className="date-picker"
                        onClick={() => {
                          setDraftCellFormats((prev) => ({
                            ...prev,
                            angaFormat: "ghatis",
                            karanaFormat: "name_only",
                            dinaPramanamFormat: "ghatis_hyphen",
                            numerals: "telugu",
                          }));
                        }}
                        style={{
                          padding: "0.35rem 0.65rem",
                          fontSize: "0.78rem",
                          fontWeight: draftCellFormats.angaFormat === "ghatis" ? 700 : 500,
                          borderColor: draftCellFormats.angaFormat === "ghatis" ? "var(--accent-secondary)" : "var(--glass-border)",
                          background: draftCellFormats.angaFormat === "ghatis" ? "var(--accent-secondary-tint, rgba(124, 58, 237, 0.12))" : undefined,
                        }}
                      >
                        ⌛ {t("filterModal.presetGhatis")}
                      </button>
                    </div>
                  </div>

                  {/* Live Preview Card */}
                  <div style={{ background: "rgba(0,0,0,0.15)", border: "1px solid var(--pg-border-soft)", borderRadius: "6px", padding: "0.6rem 0.8rem" }}>
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--accent-secondary)", marginBottom: "0.35rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      {t("filterModal.preview")}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "0.35rem", fontSize: "0.8rem" }}>
                      {[
                        { name: te ? "ఏకాదశి" : "Ekadashi", gh: "10.45", tm: "10:45 AM" },
                        { name: te ? "ద్వాదశి" : "Dwadashi", gh: "12.18", tm: "12:18 PM" },
                        { name: te ? "త్రయోదశి" : "Trayodashi", gh: "4.52", tm: "04:52 PM" },
                        { name: te ? "చతుర్దశి" : "Chaturdashi", gh: "8.15", tm: "08:15 PM" },
                        { name: te ? "పౌర్ణమి" : "Purnima", gh: "2.40", tm: "02:40 AM" },
                        { name: te ? "అమావాస్య" : "Amavasya", gh: "17.30", tm: "05:00 PM" },
                      ].map((item) => {
                        const p = parseClockParts(item.tm);
                        const isEng = draftCellFormats.numerals === "english";
                        const ghStr = formatGhatis(item.gh, draftCellFormats.angaFormat === "standard" ? "dots" : "hyphen", isEng);
                        const per = p ? getTeluguPeriod(p.h24) : { short: "", full: "" };
                        let previewStr = item.name;
                        if (draftCellFormats.angaFormat === "traditional") {
                          previewStr = `${item.name} ${ghStr} ${per.short} ${p?.h12}:${p?.mins}కు`;
                        } else if (draftCellFormats.angaFormat === "standard") {
                          previewStr = `${item.name} ${ghStr} (${item.tm})`;
                        } else if (draftCellFormats.angaFormat === "clock") {
                          previewStr = `${item.name} ${per.short} ${p?.h12}:${p?.mins}కు`;
                        } else if (draftCellFormats.angaFormat === "ghatis") {
                          previewStr = `${item.name} ${ghStr}`;
                        }
                        return (
                          <div key={item.name} style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                            <span style={{ color: "var(--accent-secondary)", fontSize: "0.65rem" }}>•</span>
                            <span style={{ fontWeight: 600 }}>{previewStr}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Individual Column Controls Grid */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "0.75rem", fontSize: "0.8rem" }}>
                    {/* Anga Format Selector */}
                    <div>
                      <div className="data-label" style={{ marginBottom: "0.25rem" }}>{t("filterModal.angaFormat")}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                        {[
                          { id: "traditional" as const, label: "[ఘ-వి] [ఉ/సా] [సమయం]కు" },
                          { id: "standard" as const, label: "[ఘ.వి] (AM/PM)" },
                          { id: "clock" as const, label: "సమయం మాత్రమే" },
                          { id: "ghatis" as const, label: "గడియలు మాత్రమే" },
                          { id: "name_only" as const, label: "పేరు మాత్రమే" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className="date-picker"
                            onClick={() => setDraftCellFormats((prev) => ({ ...prev, angaFormat: opt.id }))}
                            style={{
                              padding: "0.25rem 0.55rem",
                              fontSize: "0.75rem",
                              opacity: draftCellFormats.angaFormat === opt.id ? 1 : 0.6,
                              borderColor: draftCellFormats.angaFormat === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Sunrise / Sunset Selector */}
                    <div>
                      <div className="data-label" style={{ marginBottom: "0.25rem" }}>{t("filterModal.sunTimesFormat")}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                        {[
                          { id: "telugu" as const, label: "[ఉ/సా] HH:MMకు" },
                          { id: "clock12" as const, label: "12h (05:53 AM)" },
                          { id: "clock24" as const, label: "24h (05:53)" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className="date-picker"
                            onClick={() => setDraftCellFormats((prev) => ({ ...prev, sunriseFormat: opt.id }))}
                            style={{
                              padding: "0.25rem 0.55rem",
                              fontSize: "0.75rem",
                              opacity: draftCellFormats.sunriseFormat === opt.id ? 1 : 0.6,
                              borderColor: draftCellFormats.sunriseFormat === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Inauspicious Periods Selector */}
                    <div>
                      <div className="data-label" style={{ marginBottom: "0.25rem" }}>{t("filterModal.inauspiciousFormat")}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                        {[
                          { id: "telugu_range" as const, label: "[ఉ] నుండి ... వరకు" },
                          { id: "telugu_hyphen" as const, label: "[ఉ] - ...కు" },
                          { id: "clock12" as const, label: "12h AM/PM" },
                          { id: "clock24" as const, label: "24h" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className="date-picker"
                            onClick={() => setDraftCellFormats((prev) => ({ ...prev, inauspiciousFormat: opt.id }))}
                            style={{
                              padding: "0.25rem 0.55rem",
                              fontSize: "0.75rem",
                              opacity: draftCellFormats.inauspiciousFormat === opt.id ? 1 : 0.6,
                              borderColor: draftCellFormats.inauspiciousFormat === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Numerals Selector */}
                    <div>
                      <div className="data-label" style={{ marginBottom: "0.25rem" }}>{t("filterModal.numerals")}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                        {[
                          { id: "telugu" as const, label: t("filterModal.numeralsTelugu") },
                          { id: "english" as const, label: t("filterModal.numeralsEnglish") },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className="date-picker"
                            onClick={() => setDraftCellFormats((prev) => ({ ...prev, numerals: opt.id }))}
                            style={{
                              padding: "0.25rem 0.55rem",
                              fontSize: "0.75rem",
                              opacity: draftCellFormats.numerals === opt.id ? 1 : 0.6,
                              borderColor: draftCellFormats.numerals === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Date Format Selector */}
                    <div>
                      <div className="data-label" style={{ marginBottom: "0.25rem" }}>{t("filterModal.dateFormat")}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                        {[
                          { id: "long" as const, label: "పూర్తి (07 ఏప్రిల్, 2027)" },
                          { id: "short" as const, label: "సంక్షిప్తం (07-04-2027)" },
                          { id: "day_month" as const, label: "రోజు & నెల (07 ఏప్రిల్)" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className="date-picker"
                            onClick={() => setDraftCellFormats((prev) => ({ ...prev, dateFormat: opt.id }))}
                            style={{
                              padding: "0.25rem 0.55rem",
                              fontSize: "0.75rem",
                              opacity: draftCellFormats.dateFormat === opt.id ? 1 : 0.6,
                              borderColor: draftCellFormats.dateFormat === opt.id ? "var(--accent-secondary)" : "var(--glass-border)",
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span className="data-label">{t("filterModal.bhukti")}</span>'''

assert modal_target in text, "modal_target not found"
text = text.replace(modal_target, modal_replacement, 1)

with open(path, 'w', encoding='utf-8') as f:
    f.write(text)

print("Part 2 & 3: Cells and Filter Modal successfully updated!")

