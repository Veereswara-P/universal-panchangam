<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Localization — no hardcoded user-facing strings

This app ships three locales (`te`, `te-en`, `en` — see `messages/*.json` and
`LanguageSwitcher.tsx`). Every user-facing string (labels, headers, table
values, error/status text) must be sourced via `next-intl` (`useTranslations`)
from `messages/*.json`, never hardcoded inline as English or Telugu literals,
and never gated behind ad-hoc `locale === "te" ? ... : ...` ternaries scattered
through components.

- If a string is missing from the message files, add the key to all three
  locale files (`te.json`, `te-en.json`, `en.json`) — do not work around it
  with a literal.
- Domain terms (Rāśi, Nakshatra, Tithi, Yoga, Karana, planet names, etc.) must
  resolve through the existing `Data.rashi` / `Data.nakshatra` / `Data.planet`
  / etc. namespaces in `messages/*.json` (check the actual JSON path with a
  script before wiring up `useTranslations(...)` — namespace nesting is not
  obvious from indentation alone and a wrong guess fails silently/throws only
  at runtime), not through locally hardcoded arrays (e.g. a
  `const RASHI_ORDER = ["Mesha", ...]` used directly as display text). It's
  fine for such arrays to exist as canonical/ordering keys, but the rendered
  label must always go through a translation lookup keyed off them.
- Watch for spelling mismatches between backend-provided keys and message-file
  keys (e.g. backend `"Vrishchika"` vs. message key `"Vrischika"`) — reconcile
  with an explicit fix-up map (see `SIGN_FIX` in `src/lib/daily-panchang.ts`),
  don't silently fall back to the raw unlocalized key.
