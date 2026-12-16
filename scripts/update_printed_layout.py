with open('apps/web-client/src/components/panchang/PrintedLayoutView.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Update formatCleanTime
target1 = '''function formatCleanTime(timeStr: string | undefined | null, isTe: boolean, sunrise?: string | null): string {
  if (!timeStr) return "";
  let cleaned = timeStr.replace(/,\\s*[A-Za-z]{3}\\s*\\d{1,2}/g, "").trim();'''

replacement1 = '''function formatCleanTime(timeStr: string | undefined | null, isTe: boolean, sunrise?: string | null): string {
  if (!timeStr) return "";
  let cleaned = timeStr.replace(/,\\s*[A-Za-z]{3}\\s*\\d{1,2}/g, "").trim();
  if (cleaned === "పూర్తి" || cleaned === "రోజంతా" || cleaned.toLowerCase().includes("full")) {
    return isTe ? "పూర్తి" : "Full";
  }'''

# Normalize line endings for replacement
content_norm = content.replace('\r\n', '\n')
target1_norm = target1.replace('\r\n', '\n')
assert target1_norm in content_norm, 'target1 not found in PrintedLayoutView.tsx'
content_norm = content_norm.replace(target1_norm, replacement1.replace('\r\n', '\n'), 1)

# 2. Update CalendarGridCell tithi
target2 = '''                  {tTime ? (
                    <span style={{ fontWeight: 500, fontSize: detailFontSize, opacity: 0.88, whiteSpace: "nowrap", display: "inline-block" }}>
                      ({tTime})
                    </span>
                  ) : ""}'''

replacement2 = '''                  {tTime ? (
                    tTime === "పూర్తి" || tTime === "Full" ? (
                      <span style={{ fontWeight: 600, fontSize: detailFontSize, color: "var(--accent-secondary, #b45309)" }}>
                        {tTime}
                      </span>
                    ) : (
                      <span style={{ fontWeight: 500, fontSize: detailFontSize, opacity: 0.88, whiteSpace: "nowrap", display: "inline-block" }}>
                        ({tTime})
                      </span>
                    )
                  ) : ""}'''

target2_norm = target2.replace('\r\n', '\n')
assert target2_norm in content_norm, 'target2 not found in PrintedLayoutView.tsx'
content_norm = content_norm.replace(target2_norm, replacement2.replace('\r\n', '\n'), 1)

# 3. Update CalendarGridCell nakshatra
target3 = '''                  {nTime ? (
                    <span style={{ fontSize: detailFontSize, opacity: 0.88, whiteSpace: "nowrap", display: "inline-block" }}>
                      ({nTime})
                    </span>
                  ) : ""}'''

replacement3 = '''                  {nTime ? (
                    nTime === "పూర్తి" || nTime === "Full" ? (
                      <span style={{ fontWeight: 600, fontSize: detailFontSize, color: "var(--accent-secondary, #b45309)" }}>
                        {nTime}
                      </span>
                    ) : (
                      <span style={{ fontSize: detailFontSize, opacity: 0.88, whiteSpace: "nowrap", display: "inline-block" }}>
                        ({nTime})
                      </span>
                    )
                  ) : ""}'''

target3_norm = target3.replace('\r\n', '\n')
assert target3_norm in content_norm, 'target3 not found in PrintedLayoutView.tsx'
content_norm = content_norm.replace(target3_norm, replacement3.replace('\r\n', '\n'), 1)

with open('apps/web-client/src/components/panchang/PrintedLayoutView.tsx', 'w', encoding='utf-8') as f:
    f.write(content_norm)

print('PrintedLayoutView.tsx successfully updated')

