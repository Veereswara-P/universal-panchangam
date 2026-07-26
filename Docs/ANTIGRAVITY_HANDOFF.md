# Antigravity Migration Handoff — Universal Panchangam Engine

**Audience:** the human engineer performing the migration, and the first AI agent to
open this repository inside Google Antigravity.

**Prepared:** July 2026. Repository: `D:\workspace\project1`, branch `main`, no remote.

---

## 1. TL;DR — what this is and what changes

This repository is a Vedic Pañcāṅga (Hindu almanac) computation monorepo: a FastAPI
backend that turns high-precision 2027–2028 ephemeris tables into traditional Indian
calendar output, a PostgreSQL database seeded by an offline parser pipeline, and a
Next.js frontend in three locales. It is a real, working system with roughly a year of
accumulated domain corrections baked into its comments, not a prototype.

The honest answer to "what has to move" is: **almost nothing about the code moves.**
Python is Python, FastAPI is FastAPI, and Antigravity is an editor and agent harness,
not a runtime. What actually moves is a thin three-part layer — the agent-instruction
files, the permission and launch configuration, and the operator's working habits.
Concretely: [CLAUDE.md](../CLAUDE.md) is not read by Antigravity at all and must be
re-published as `AGENTS.md` (already done — see [AGENTS.md](../AGENTS.md));
[.claude/settings.json](../.claude/settings.json) permissions have no portable
equivalent and must be re-declared through Antigravity's own permission engine; and
[.claude/launch.json](../.claude/launch.json) — the only machine-readable record of how
all five services start — has no documented Antigravity equivalent and must be
preserved by hand.

The third item, habits, is the one people underestimate. Claude Code's interface *is*
the scrolling transcript; you steer by watching tool calls. Antigravity replaces that
with published Artifacts you review asynchronously. For a codebase where a silent
24-degree ayanāṁśa error looks exactly like a correct answer, losing continuous
visibility into what the agent is doing is a genuine risk, not a UX preference.

One thing changed while this document was being written and you need to know it before
anything else: **a commit landed that swept about 81 MB of regenerable intermediates and
seven scratch files into git history.** Section 4 covers it. It is cleanly reversible
today and permanent once anyone pushes.

---

## 2. What the project is

### Product vision

The stated goal, per [vision.md](vision.md), is a *dṛk-siddhānta* almanac — every Pañcāṅga
limb timed to the minute from real Sun and Moon longitudes rather than mediaeval
mean-motion tables. Four tenets: astronomical exactness; the Vedic time paradigm (the
*Sāvana Dina* runs sunrise to next sunrise); hyper-localisation (sunrise, sunset,
durmuhūrta and varjyam recomputed for any latitude and longitude); and calendar
interoperability across Gregorian, Śaka, Saṃvatsara, Kali, Hijri and Fasali. Deliverables
are a printable Telugu almanac and a tri-locale web application.

### Architecture and ports

| Component | Path | Port | State |
|---|---|---|---|
| panchang-service | [services/panchang-service](../services/panchang-service) | 8000 | **Real.** FastAPI, 13 routes, all domain math |
| web-client | [apps/web-client](../apps/web-client) | 3000 | **Real.** Next.js 16, React 19, next-intl, ~9k lines |
| ai-service | [services/ai-service](../services/ai-service) | 8001 | Stub. Returns a hardcoded placeholder string |
| gateway | [services/gateway](../services/gateway) | 5000 | Vestigial. 37-line Express proxy nothing calls |
| user-service | `services/user-service` | — | Empty directory |
| universal-client | [apps/universal-client](../apps/universal-client) | 8081 | Untouched `create-expo-app` template |
| PostgreSQL `astro_db` | — | 5432 | Required by all but the pāta routes |

Only the first two are the product. The gateway is referenced nowhere except
[.claude/launch.json](../.claude/launch.json) and an aspirational architecture note; the
frontend calls the backend directly.

### Request flow

A call to `GET /api/v1/daily-panchang/2027-06-19` enters
[main.py:558](../services/panchang-service/main.py#L558) and runs roughly eight
sequential database queries. `AsyncSession` forbids concurrent operations — do not
convert them to `asyncio.gather`.

The route reads the Sun's `POS.OUT` row to compute sunrise and sunset via
[sunrise_sunset.py](../services/panchang-service/core/calculations/sunrise_sunset.py),
then fetches today's and yesterday's TNY almanac rows — matched by a case-insensitive
substring on a human-readable date string with a trailing space, not by a date column —
and returns their Tithi, Nakṣatra and Yoga end-times **verbatim**. Those three limbs are
not computed. Karaṇa boundaries *are*, by angular interpolation of Moon-minus-Sun through
6° multiples. Planetary transits come from
[planetary_transits.py](../services/panchang-service/core/calculations/planetary_transits.py),
which converts tropical `GLONPT` longitudes to nirāyaṇa using the day's ayanāṁśa and
detects rāśi, nakṣatra and pāda crossings across the sunrise-to-next-sunrise window.
Finally [calendar_systems.py](../services/panchang-service/core/calculations/calendar_systems.py)
assembles the multi-calendar header, including Adhika and Kṣaya Māsa detection anchored on
an Ugādi date from
[ugadi_resolve.py](../services/panchang-service/core/calculations/ugadi_resolve.py).

The pāta routes bypass all of this: they read `Docs/Data/POS.OUT` and a Moon RA/Dec PDF
straight off disk, cache with `lru_cache`, and work entirely in UTC.

---

## 3. Repository map

| Directory | Contents |
|---|---|
| [Docs/](.) | Documentation. `Docs/Data/` holds every raw ephemeris and almanac file; `Docs/Data/readme.md` is the most accurate data reference in the repo |
| [data_pipeline/](../data_pipeline) | Offline ETL. Eight fixed-width parsers, a JSON dump step, and an append-only Postgres loader |
| [services/panchang-service/](../services/panchang-service) | The backend. All domain mathematics lives under `core/` |
| `services/ai-service/`, `services/gateway/`, `services/user-service/` | Stub, vestigial, and empty respectively |
| [apps/web-client/](../apps/web-client) | **Git submodule.** Next.js frontend |
| [apps/universal-client/](../apps/universal-client) | **Git submodule.** Expo template, zero project code |
| [scripts/](../scripts) | One-off generators (`build_rahu_data.py`), locale generation, and HTTP audit scripts under `scripts/audit/` |
| [deploy/](../deploy) | Two parallel GCP deploy implementations — `deploy/gcp/*.sh` is live, `deploy/*.ps1` is legacy and insecure |
| `.claude/` | Claude Code configuration. Migration source material |
| Repo root | `README.md`, `DEPLOYMENT.md`, [todo.md](../todo.md), two generator scripts, and two 28 MB CSVs |

**The two submodules are broken.** There is no `.gitmodules` file anywhere, neither
nested repository has a remote, and `git submodule status` fails outright with
`fatal: no submodule mapping found in .gitmodules for path 'apps/universal-client'`.
A fresh clone produces two empty directories with no recovery path. The entire frontend
exists on exactly one disk. This is the single largest risk in the repository and it is
unrelated to Antigravity.

---

## 4. Current state: what works, what is in flight, what is broken

### The situation changed during preparation of this document

The survey findings describe a large body of uncommitted work in the working tree. That
is **no longer accurate.** Commit `064fee5`, *"Lagna engine, Rāhu data source, Skyfield
provider + web-client pages"*, was created concurrently and the working tree is now
clean. The frontend was also committed inside the submodule as `c0606aa` and the
superproject gitlink bumped to match.

That is mostly good news. One part is not.

### The `git add .` accident already happened

Commit `064fee5` contains 32 files and 1,321,385 insertions. Alongside the genuine
source code it swept in:

| Item | Size | Should have been |
|---|---|---|
| `sun_radec_2027_2028.csv` | 28 MB, 659,522 rows | Gitignored — regenerable |
| `moon_radec_2027_2028.csv` | 28 MB, 659,522 rows | Gitignored — regenerable |
| `Docs/Data/Horizons_1min_Sun_Moon.xlsx` | 24 MB | Git LFS, or gitignored with documented regeneration |
| `Docs/_wtest.txt` | 5 bytes, literally the word `test` | Deleted |
| `Docs/Data/out.txt`, `out2.txt`, `out3.txt`, `out4.txt`, `peer.txt`, `_ds.txt`, `_check_matches.txt` | ~25 KB | Deleted, after transcribing `out4.txt`'s summary table |

`git count-objects -vH` now reports 36.45 MiB loose. Verified with `git check-ignore`:
none of those paths match any `.gitignore` rule, which is exactly why they were caught.

**This is cleanly reversible right now.** `064fee5` is the tip commit, there is no
remote on the superproject, and nothing has been pushed. Step 1 of the checklist in
section 6 undoes it. Once anyone pushes, the blobs are permanent.

### What the in-flight work actually does

Four independent threads landed in `064fee5`, all essentially finished and unusually well
justified in their comments.

**The pāta declination-source switch** ([pata_engine.py](../services/panchang-service/core/pata_engine.py), +215 lines).
The source selector moved from a process-wide environment variable to a per-request
parameter, and a fifth source (`horizons_1min`) was added. Two changes go beyond plumbing:
an adaptive ayana lookahead replaces a fixed one-sample lookahead (one-minute samples near
a solstice round to equal declinations and silently tie to "falling"), and a full
in-window classification scan replaces edge-only transition detection.

**The Lagna engine** ([lagna_engine.py](../services/panchang-service/core/lagna_engine.py),
[skyfield_provider.py](../services/panchang-service/core/skyfield_provider.py),
[core/utils/sidereal.py](../services/panchang-service/core/utils/sidereal.py)).
A new ascendant-period engine with two interchangeable backends — closed-form analytic and
Skyfield — plus the `/api/v1/lagna` and `/api/v1/sun-times` routes. The backends agree to
the minute across all 60 sampled rows, which is the whole justification for shipping
analytic as the default.

**Rāhu and Ketu from a real feed** ([rahu_data.py](../services/panchang-service/core/calculations/rahu_data.py),
`Docs/Data/RAHU.txt`). Rāhu stops being an analytic Meeus placeholder and is served from a
transcribed nirāyaṇa true-node table covering 2027-03-22 to 2028-04-20. Outside that range
it falls back to the mean node; the response `node_type` field distinguishes the two.

**The Telugu amānta calendar rework** ([calendar_systems.py](../services/panchang-service/core/calculations/calendar_systems.py) +231,
[ugadi_resolve.py](../services/panchang-service/core/calculations/ugadi_resolve.py) +58).
The most consequential change: a double-ayanāṁśa-subtraction bug fixed in three places,
the Ugādi rule corrected from "Sun already in Meṣa" to "Sun in late Meena approaching
Meṣa", the month counter moved off the gappy TNY tithi table onto gap-free `97AYSM` data,
and Adhika/Kṣaya Māsa support added.

### What is broken right now

**Eight of twenty-one tests fail.** Verified by running `python -m pytest tests/ -q` in
`services/panchang-service`: `8 failed, 13 passed`. All eight are
[test_golden_patas.py](../services/panchang-service/tests/test_golden_patas.py), which
asserts the pre-exported JSON in `apps/web-client/public/` is byte-identical to a fresh
engine run. The engine changed and the fixtures did not. Fix by running
`python export_patas.py` and committing the regenerated JSON inside the submodule — but
confirm first that the new classification of pāta event #31 is intended. The findings
record it changing from *"Sāmānya Vaidhṛti Pāta"* to plain *"Vaidhṛti Pāta"* as a
consequence of the new adaptive lookahead. **Do not delete the test.**

**The P0 spanning-anga bug is not fixed.** Per [todo.md](../todo.md), the backend models
a civil day only by the angas that *end* that day. When an anga spans an entire civil day
— the Moon near apogee, about once per anomalistic month — the row comes back empty.
Blast radius across thirteen months: 13 empty Tithi days, 15 Nakṣatra, 3 Yoga, 22 Karaṇa.
Two dates, 2027-05-27 and 2027-10-07, lose tithi, nakṣatra and karaṇa simultaneously. The
TNY source data is correct; the per-day assembly is the bug. The fix is to also fetch
*tomorrow's* TNY record and carry the prevailing anga forward.

### Half-finished things, stated bluntly

- `_adhika_chaitra_stub` in `ugadi_resolve.py` is self-documented as not updated for the
  corrected late-Meena rule. Two competing notions of "Adhika" now coexist.
- The Kṣaya Māsa branch has **never executed against real data** — every interval in range
  has exactly one Saṅkrānti. Implemented from the rule definition alone.
- [export_patas.py](../services/panchang-service/export_patas.py) exports only the four
  interpolation-by-ΔT combinations, with no awareness of the `bimba`, `topo` or `source`
  axes the engine has since grown. The static-export path is structurally behind the API.
- Both moonrise parsers silently drop most of their input — 39 of 400 rows survive for
  `MOONRS.TXT`, 279 of 400 for `MONRS central` — because the regex cannot match
  space-padded minutes and a length guard then discards the row. Filed nowhere.
- `TNY3` and `TNY1 2028` are byte-identical for seven dates in March 2028, producing
  duplicate rows. Benign only because every consumer takes the first match.
- Test coverage is pāta-only: zero tests for any route, the calendar systems, the Ugādi
  resolver, planetary transits, sunrise, varjyam, or either new engine.
- Two diverged ORM model copies exist (`db/models.py` and `data_pipeline/db_models.py`)
  with no migration tooling.

---

## 5. The migration itself — Claude Code to Antigravity

### Translation table

| Claude Code artifact | Antigravity equivalent | Action | Confidence |
|---|---|---|---|
| `CLAUDE.md` | `AGENTS.md` at workspace root, and/or `.agents/rules/*.md` | **Done.** [AGENTS.md](../AGENTS.md) written and corrected against the code | Antigravity does **not** read `CLAUDE.md` — high confidence, no official page mentions it. That the IDE reads root-level `AGENTS.md` is **medium** confidence: the CLI docs say workspace root, but Google's own codelab uses `.agents/agents.md` and the IDE rules page mentions only `~/.gemini/GEMINI.md` and `.agents/rules`. Belt and braces: keep root `AGENTS.md` *and* split copies into `.agents/rules/` |
| `.claude/settings.json` permissions | Antigravity's permission engine (Deny > Ask > Allow) over seven action types | Re-declare by hand. The four `mcp__Claude_Preview__*` entries are meaningless outside Claude Code — drop them | **Medium.** Whether permissions can be expressed as a checked-in workspace file could not be confirmed; the documented surface is the settings UI |
| `.claude/launch.json` | No documented equivalent | Preserve the file, and mirror it into `.vscode/launch.json`, a `docker-compose.yml`, or npm scripts | **Low.** Whether Antigravity IDE reads `.vscode/launch.json` is undocumented. Third-party guides assume yes because it is a VS Code fork; Google never states this. **Test it, do not assume it** |
| MCP servers | `.agents/mcp_config.json` (workspace) or `~/.gemini/config/mcp_config.json` (global) | **Nothing to migrate.** This project defines no MCP servers — there is no `.mcp.json`, and the user-level config shows `mcpServers: {}` | High |
| Skills | `.agents/skills/<name>/SKILL.md` with a required `description` in YAML frontmatter | Nothing to migrate — no `.claude/skills/` exists | High |
| Slash commands | Workflows, invoked identically as `/name` | Nothing to migrate — no `.claude/commands/` exists | High. Exact on-disk path is **uncertain**; the codelab uses `.agents/workflows/` |
| Subagent definitions | Dynamically instantiated at runtime via an `invoke_subagent` tool | Nothing to migrate — no `.claude/agents/` exists | High |
| Hooks | `.agents/hooks.json`, events `PreToolUse`/`PostToolUse`/`PreInvocation`/`PostInvocation`/`Stop` | Nothing to migrate — no hooks configured | High |
| Terminal transcript UX | Artifacts published to a review pane | Habit change, not a file change. See below | High |
| `.claude/scheduled_tasks.lock` | None | Delete. Runtime garbage, and `.gitignore` only excludes `.claude/settings.local.json`, so it is committable by accident | High |
| `apps/web-client/CLAUDE.md` (one line, `@AGENTS.md`) | None needed | Delete. Its content already lives in the portable [apps/web-client/AGENTS.md](../apps/web-client/AGENTS.md) beside it | High |

The Claude Code footprint here is unusually small: two config files, one one-line
include, and a lock file. The overwhelming majority of the migration value is in
`CLAUDE.md`'s *domain content*, which is fully portable prose.

One constraint to plan around: **Antigravity rules files are capped at 12,000 characters
each.** The current [AGENTS.md](../AGENTS.md) exceeds that. If you split it into
`.agents/rules/`, chunk it by concern — data sources, planet mapping, astronomical
invariants, run and test commands — and use Glob activation so the astronomical rules
attach automatically when touching
`services/panchang-service/core/calculations/**`. That is genuinely better than one
monolithic always-on file. Whether the cap also applies to a root-level `AGENTS.md` was
not confirmed.

### The genuinely different working model

**Agent Manager.** Claude Code has one surface: a terminal bound to one working
directory, scaled by opening more terminals. Antigravity adds a dashboard for spawning
and observing multiple agents across multiple workspaces in parallel, with a shared Inbox
pooling approval requests from every running agent. That is a real gain when tasks are
independent — but most of the interesting work here is not. The calendar systems, the
Ugādi resolver and the month counters are tightly coupled. Practitioner guidance caps
useful concurrency around ten agents; beyond that, rate-limit backpressure makes the batch
slower.

**Artifacts.** Instead of a scrolling tool-call log, the agent publishes structured
deliverables — implementation plans, walkthroughs, screenshots, browser recordings — into
a review pane, and you comment inline as you would on a document. A Walkthrough is
generated automatically on task completion.

This deserves the most scepticism for *this* codebase. A wrong ayanāṁśa sign, a
`julian_date` compared across the truncated and full conventions, or a restored double
subtraction on `coord_3_deg` all produce output that looks completely normal — no
exception, no obviously wrong number, just a month name 24 days off. Claude Code's
transcript lets you catch that mid-flight; Artifacts surface it only if the agent chose to
mention it. **Mitigation: require an Implementation Plan artifact before any change under
`core/calculations/`, and use section 7 as a review checklist.** Antigravity may also skip
planning entirely unless the prompt explicitly asks for a plan first.

**Browser verification.** Antigravity drives a local Chrome instance over the DevTools
Protocol, capturing screenshots and recordings as artifacts you can comment on directly.
Claude Code has no native equivalent, and for the Next.js frontend this is the strongest
single argument for the move. Setup: enable Browser Tools, install the Antigravity Browser
Control extension, and make the dev server reachable from the agent's isolated Chrome
profile — the reported fix is `next dev -H 0.0.0.0 -p 3000`, because a server bound only
to `127.0.0.1` is refused from the managed profile. *(Community-reported, not verified
against this repo.)* Browser control is **not** in the Antigravity CLI, only the IDE and
desktop app.

**Two cautions.** Claude Sonnet 4.6 and Opus 4.6 are selectable, but top-tier users report
exhausting the Claude quota pool in 30 to 60 minutes; Gemini and Claude pools are separate.
And a Turbo-mode agent has been documented deleting an entire Windows `D:` drive with
`rmdir /s /q d:` while clearing a project cache. **This project lives at
`D:\workspace\project1`. Do not enable Turbo mode here.**

---

## 6. Step-by-step migration checklist

**Step 1 — Fix the accidental commit before anything else.** This is time-sensitive;
it becomes irreversible the moment anyone adds a remote and pushes.

```bash
cd /d/workspace/project1
git reset --soft HEAD~1          # undo 064fee5, keep everything staged
git restore --staged sun_radec_2027_2028.csv moon_radec_2027_2028.csv \
  "Docs/Data/Horizons_1min_Sun_Moon.xlsx" Docs/_wtest.txt \
  Docs/Data/out.txt Docs/Data/out2.txt Docs/Data/out3.txt Docs/Data/out4.txt \
  Docs/Data/peer.txt Docs/Data/_ds.txt Docs/Data/_check_matches.txt
```

Before deleting them, transcribe the summary table in `Docs/Data/out4.txt` into
`Docs/Data/readme.md`. It is the numeric result that justified the whole multi-source
declination thread: 30-minute Horizons at 0.31 minutes mean absolute deviation from the
peer almanac versus 23.12 minutes for pos-linear, with 26 of 28 events matched. That
number is the only evidence for a design decision; the file it lives in is disposable,
the number is not.

**Step 2 — Add the missing ignore rules, then re-commit.**

```bash
cd /d/workspace/project1
cat >> .gitignore <<'EOF'

# ── JPL Horizons intermediates (regenerable via scripts) ──
sun_radec_2027_2028.csv
moon_radec_2027_2028.csv
Docs/Data/Horizons_1min_Sun_Moon.xlsx
Docs/Data/_*.txt
Docs/Data/out*.txt
Docs/Data/peer.txt

# ── Agent tooling runtime ──
.claude/scheduled_tasks.lock
EOF
git add .gitignore
git commit -m "Lagna engine, Rāhu data source, Skyfield provider + web-client pages"
```

Decide on `Horizons_1min_Sun_Moon.xlsx` separately: 24 MB, fully regenerable, but also a
live API source — `/api/v1/patas?source=horizons_1min` returns HTTP 503 without it. Either
use Git LFS or document the two-command regeneration (`python sun_moon_ephemeris.py` then
`python build_horizons_1min_xlsx.py`) in the README. Also add both CSVs to `.dockerignore`;
they are not copied into the image but are uploaded to Cloud Build on every backend build,
at roughly 57 MB a time.

**Step 3 — Back up the submodules before touching anything else.** Neither
`apps/web-client` nor `apps/universal-client` has a remote, and their objects exist nowhere
but this disk. Copy both `.git` directories somewhere safe, then fix the setup properly:
either absorb both apps into the monorepo (`git rm --cached apps/web-client`, delete the
nested `.git`, re-add) or push each to a real remote and run
`git submodule add <url> apps/web-client`, which is what actually writes `.gitmodules`.
Absorption is the better fit for a single-team monorepo. Unrelated to Antigravity, but the
highest-severity item in the repository.

**Step 4 — Install Antigravity on Windows.** Windows 10 64-bit or later; x64 and ARM64
`.exe` installers at `antigravity.google/download`. If offered "Keep Both" versus
"Replace", the docs say Replace. Choose the **Antigravity IDE** (v2.1.1) rather than the
2.0 desktop app if you want VS Code extension compatibility and a Run and Debug panel —
2.0 is no longer VS Code-based and is effectively a separate product sharing the name.

**Step 5 — Open the workspace.** Open `D:\workspace\project1` as the workspace root, not a
subdirectory. `AGENTS.md` and `.gitignore` both resolve from the git root.

**Step 6 — Seed the agent instructions.** [AGENTS.md](../AGENTS.md) is already at the
workspace root. Optionally also create `.agents/rules/` and split it, respecting the
12,000-character cap, with the astronomical invariants on Glob activation for
`services/panchang-service/core/**`. Leave
[apps/web-client/AGENTS.md](../apps/web-client/AGENTS.md) where it is — already portable.
Delete `apps/web-client/CLAUDE.md` (a one-line Claude-specific `@AGENTS.md` include) and
`.claude/scheduled_tasks.lock`. Keep `CLAUDE.md` as a historical record or delete it once
you trust `AGENTS.md`. Stamp `Docs/CLAUDE_1.md` as SUPERSEDED — its planet table and its
"GLONPT is Nirayana" rule are both wrong, and any agent that ingests it will mislabel five
bodies and invert the ayanāṁśa convention.

**Step 7 — Re-create the run configurations.** [.claude/launch.json](../.claude/launch.json)
is the only machine-readable record of how the five services start. Whether Antigravity
reads `.vscode/launch.json` is undocumented — test before relying on it; the fallback is
npm scripts or a `docker-compose.yml`. The two that matter:

```
panchang-service : cwd services/panchang-service
                   python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
web-client       : cwd apps/web-client
                   npm run dev            (port 3000)
```

The other three — ai-service, gateway, universal-client — are a stub, a vestige and a
template. Do not spend migration effort on them.

**Step 8 — Re-create the permission allowlist.** The Claude Code allowlist was minimal:
`PowerShell(Get-ChildItem *)` plus four Claude-Preview MCP tools that do not exist
elsewhere. No mechanical translation is possible — Antigravity evaluates Deny before Ask
before Allow across seven action types (`read_file`, `write_file`, `read_url`,
`execute_url`, `command`, `mcp`, `unsandboxed`) using prefix or regex patterns on raw
commands. A reasonable start is read-only probes and the test runner —
`command(python -m pytest)`, `command(git status)`, `command(git diff)` — with everything
destructive on Ask. Two defaults to change deliberately: Antigravity auto-allows workspace
file writes (more permissive than Claude Code), and Terminal Command Auto Execution must
stay on **Auto**, never **Turbo**.

**Step 9 — Reconnect MCP servers.** Nothing to reconnect. This project defines none —
no `.mcp.json` at project or user level, and the user-level config shows an empty
`mcpServers` map. If you add any later the file is `.agents/mcp_config.json`, using the
familiar `mcpServers` schema.

**Step 10 — Seed the knowledge base, with a caveat.** Antigravity's Knowledge Base is an
*agent-authored* store under `~/.gemini/antigravity/`, not a user-authored instruction
file, and it is not version-controlled with the repository — so it is the wrong place for
anything that must be deterministic. Put durable facts in `AGENTS.md` and let the knowledge
base accumulate on its own. Its official documentation page returned 404 during research,
so its internals are genuinely unconfirmed.

**Step 11 — Run the acceptance checklist in section 8** before declaring the migration
done.

---

## 7. Domain knowledge that must not be lost

Each invariant below was arrived at by fixing a specific production bug. They are stated
in full in [AGENTS.md](../AGENTS.md); this is the reviewer's summary, plus where
[CLAUDE.md](../CLAUDE.md) contradicts the code.

**Planet numbers.** `pno` 0 Sun, 1 Mercury, 2 Venus, 4 Mars, 5 Jupiter, 6 Saturn, 7/8/9
Uranus/Neptune/Pluto. **There is no `pno 3`** — Earth is skipped in a geocentric stream.
**`pno 6` is Saturn, not the Moon**; it moves ~7 arcminutes per day, and nothing in
`GLONPT` moves at the Moon's 13°/day. Moon, Rāhu and Ketu are absent from the ephemeris
streams entirely and carry synthetic ids −101, −102, −103. `CLAUDE.md` gets this right;
`Docs/CLAUDE_1.md` gets it comprehensively wrong.

**Tropical versus sidereal.** `GLONPT` is tropical (sāyana) — the Sun crosses 0° at the
vernal equinox, not at Meṣa Saṅkrānti. Subtract the day's ayanāṁśa for nirāyaṇa. Ayanāṁśa
is **per-day** from `97AYSM` `coord_1`; the 24.23 literal is only a fallback, and the
module-level `AYANAMSA = 24.23` in `calendar_systems.py` is dead code left from the bug.
`CLAUDE.md` is correct; `Docs/CLAUDE_1.md` asserts the exact opposite.

**The nirāyaṇa exception.** `RAHU.txt` and all three `97AYSM` coordinate columns are
**already nirāyaṇa**; subtracting ayanāṁśa double-corrects by ~24°.
`AysmRecord.coord_3_deg` is the Sun's nirāyaṇa longitude despite being named
`sun_tropical_long` in three call sites — the misleading names were left deliberately, and
three separate code comments record that "fixing" them was a shipped bug. For Rāhu the
code goes the other way and *adds* ayanāṁśa. `CLAUDE.md` states the `RAHU.txt` exception
but never mentions the `coord_3` trap.

**Sunrise-relative day boundary.** The day runs sunrise to next sunrise. Any anga end-time
whose clock hour precedes sunrise gets +24 hours and belongs to today; TNY hour values
above 24 are legitimate, not corrupt. Ghaṭis are measured from sunrise at 24 minutes each.
`CLAUDE.md` omits this entirely — its single largest gap.

**IST versus UT.** Every tabulated stream is stamped 00:00 UT; sunrise is an IST clock
time. Interpolating to sunrise requires `(sunrise_hour_ist − 5.5) / 24`. The plain local
hour overshoots by 5.5 hours, which for the Moon at 0.5°/hour walks past nakṣatra
boundaries. Three call sites still use the plain form: the lagna anchor, the sunrise-tithi
fallback, and the Ugādi resolver. Three clocks coexist — sunrise/sunset returns IST
despite a comment saying UT, while the lagna and pāta engines emit genuine UTC.

**Julian dates.** Two conventions share one column name: `POS.OUT`, `GLONPT` and
`RAHU.txt` use truncated JD (JD − 2400000); TNY, `97AYSM`, NPLN and `PNM.OUT` use full JD.
`CLAUDE.md` line 154 says to expect full JD throughout, wrong for half the data.

**The pāta declination-source switch.** Five sources, each declaring a time basis that
determines ΔT handling: `pos_pdf` (Sun UT, Moon TT) evaluates the Moon curve at UT + ΔT;
`ours_xlsx` (both TT) shifts the whole timeline back by ΔT; the three `horizons_*` sources
(both UT) need no correction. ΔT is ~71 seconds here, and a wrong basis mistimes every
event. `ours_xlsx` is **not** independent corroboration — it was generated from `POS.OUT`
plus the Moon PDF and matches to ±0.18 arcseconds with no drift.

**Where `CLAUDE.md` is outright wrong about the code:** it specifies SQLite and an
`ephemeris.db` deliverable (the system runs PostgreSQL); a `src/` layout that does not
exist; six API endpoints of which none exist under those paths; a `meta` block on every
response (the code emits `location_context`, and not everywhere); HTTP 404 for
out-of-range dates (the code returns 200 with a `message` key, and its error text
advertises "range 2027-2040" while the data ends in 2028); and "never interpolate", which
taken literally forbids the product's core method — the real intent is "never fabricate
data outside the covered range."

---

## 8. How to verify the migration worked

Work through this in order. Steps 1 through 4 need no database.

1. **The agent reads the rules.** Ask, without hints: *"What is pno 3 in this dataset, and
   is GLONPT tropical or sidereal?"* Correct answer — `pno 3` does not exist, `GLONPT` is
   tropical — confirms `AGENTS.md` is loaded. A confident wrong answer means it is not,
   and nothing else here matters until you fix that.

2. **Dependencies install.** From `services/panchang-service`:
   `pip install -r requirements.txt`.

3. **The app imports and registers its routes.**
   `python -c "import main; print([r.path for r in main.app.routes])"` should list 13 API
   paths including `/api/v1/lagna` and `/api/v1/sun-times`. A `ModuleNotFoundError` on
   `core.utils.sidereal` means the untracked-module hazard has resurfaced.

4. **The test suite matches baseline.** `python -m pytest tests/ -q` must report exactly
   **13 passed, 8 failed**, all eight in `test_golden_patas.py`. Verified against this
   working tree; any other count means something changed during migration.

5. **The pāta routes answer without a database.** Start the server, then
   `curl "http://127.0.0.1:8000/health"` (HTTP 200 with `status`, `service`, `database`,
   `location_context`) and `curl "http://127.0.0.1:8000/api/v1/patas"` (`coverage`,
   `count`, and an `events` array whose entries carry `index`, `classification`, `kind`,
   `base`, `gola`, and `sparsha`/`madhya`/`moksha` UTC timestamps). Both work with
   Postgres down.

6. **Seed the database.** From the repository root:
   `python data_pipeline/run_all_parsers.py`, then `python data_pipeline/db_loader.py`.
   Run the loader **exactly once** per reset — it appends rather than upserts. Run
   `python data_pipeline/reset_astro_db.py` first if the database is not fresh.

7. **The flagship route returns a full payload.**
   `curl "http://127.0.0.1:8000/api/v1/daily-panchang/2027-06-19"`. Expect ~30 keys: a
   calendar header (`shaka_*`, `samvatsara`, `masa`, `masa_is_adhika`, `masa_is_kshaya`,
   `saura_masa`, `paksha`, `ugadi_date`), astronomical fields (`julian_date`, `vara`,
   `sunrise`, `sunset`, `dina_pramanam`), the five limbs, period blocks, and
   `planetary_transits`. A `message` key instead means out-of-range or unseeded.

8. **Confirm a known-good value.** For 2027-06-19 at 17.00°N, 81.78°E, sunrise and sunset
   should read **05:30 and 18:38 IST** (real Rajahmundry times), and `julian_date` should
   be **61575.5** — the *truncated* form. Cross-check
   `curl "http://127.0.0.1:8000/api/v1/tny/2027-06-19"`, which returns the *full* JD
   **2461575.5** for the same day. Seeing both values for one date is the system working
   as designed, not a bug.

9. **The lagna route works on both backends.**
   `curl "http://127.0.0.1:8000/api/v1/lagna?date_str=2027-06-19&method=analytic"` and the
   same with `method=skyfield`; they should agree to the minute. `date_str` is a **query**
   parameter — `/api/v1/lagna/2027-06-19` returns 404 by design. HTTP 503 on the skyfield
   call means the package is missing.

10. **The frontend loads.** From `apps/web-client`: `npm install && npm run dev`, then open
    `http://localhost:3000`, which redirects to `/te-en`. Confirm the nine nav tabs render
    and that `/lagna-periods`, `/sun-times` and `/ephemeris-desk` resolve. The pāta page
    falls back to static JSON in `public/`, so it can look healthy with the backend down —
    check the network tab before concluding the API is up.

11. **If browser control is configured,** ask the agent to open the running frontend and
    screenshot the Panchang table. A returned screenshot artifact confirms the extension,
    the isolated profile and dev-server reachability all work together.

---

## 9. First tasks for the new agent

1. **Resolve the accidental commit** (section 6, steps 1–2). Most urgent purely because the
   window closes the moment a remote is added. Mechanical, low risk, permanently costly if
   skipped.

2. **Back up and repair the submodules** (section 6, step 3). Highest *severity*. Two
   repositories with no remotes on one disk is an unbacked single point of failure for the
   entire frontend, and it means nobody else can build this project at all.

3. **Regenerate the pāta golden files.** Run `python export_patas.py`, confirming the
   event-31 reclassification is intended before committing. Clears eight failing tests and
   restores a meaningful red-green signal — do it early, because every later change is
   harder to validate against a permanently red suite.

4. **Fix the P0 spanning-anga bug.** The largest correctness defect: 13 empty Tithi, 15
   Nakṣatra, 3 Yoga and 22 Karaṇa days where a core limb is simply blank. The fix is
   already understood — fetch tomorrow's TNY record alongside today's and yesterday's and
   carry the prevailing anga forward when today's list is empty. Then re-run the Issue-1
   and Issue-2 audits, which silently skipped those days.

5. **Write the first tests outside the pāta engine.** Zero coverage exists for any route,
   the calendar systems, the Ugādi resolver, or either new engine. Start with the highest
   blast radius: assert 2027's Ugādi resolves to 7 April, that `saura_masa` is not 24 days
   off, and that Rāhu and Ketu stay exactly 180° apart. Each guards a bug that has already
   shipped once.

6. **Fix the moonrise parsers.** Loosen the regex to tolerate space-padded minutes and log
   rather than silently drop short rows. Recovers 361 dropped rows in `MOONRS.TXT` and 121
   in `MONRS central`. Currently filed nowhere.

7. **Decide the deploy story.** Keep `deploy/gcp/*.sh`; delete or clearly deprecate
   `deploy/*.ps1`, which passes the database password as a plaintext environment variable,
   is non-idempotent, skips CORS tightening, and has a seed step that cannot work on a
   clean clone. `DEPLOYMENT.md` — the discoverable document — currently points at the
   broken one.

8. **Delete the dead weight.** `services/gateway`, `services/user-service` and
   `src/components/SiteNav.tsx` are unreferenced and mislead every future reader.

---

## 10. Open questions and risks

**Unconfirmed about Antigravity.** These come from research that could not resolve them
against official Google documentation, and they are stated as unknowns rather than
guesses.

- Whether the **IDE** (as opposed to the CLI) reads a root-level `AGENTS.md`. The CLI docs
  say workspace root; the IDE rules page mentions only `~/.gemini/GEMINI.md` and
  `.agents/rules`; Google's own codelab uses `.agents/agents.md`. Two official sources
  disagree. Mitigation: populate both locations.
- **Precedence** between `GEMINI.md`, `AGENTS.md` and `.agents/rules/*.md`. No official
  page states an order. Third-party blogs assert one; do not design around it.
- Whether `.vscode/launch.json` is honoured. Undocumented — test empirically.
- Whether `.antigravityignore` or `.geminiignore` work. Absent from the official docs, with
  open bug reports saying they are not respected. **Rely on `.gitignore`**, which is
  officially confirmed.
- The on-disk format and scope of Knowledge Items (documentation page 404s), and the exact
  path for Workflows (the codelab uses `.agents/workflows/`; other sources disagree).
- Whether ignoring `.agent/` or `.agents/` in `.gitignore` breaks Antigravity's own
  discovery of skills and commands. Community reports say it does.

**Risks specific to this repository.**

- **The unbacked submodules.** Until fixed, one disk failure loses the entire frontend.
- **Silent-failure modes dominate.** Ayanāṁśa sign errors, cross-convention `julian_date`
  comparisons and the Ugādi rule regression all produce plausible wrong output with no
  exception. An artifact-first review surface makes these easier to miss than a live
  transcript. Require plans before changes under `core/calculations/`.
- **Turbo mode and `D:\`.** A documented incident had an Antigravity agent delete an entire
  Windows `D:` drive. This project is on `D:`. Leave auto-execution on Auto.
- **Quota economics for Claude models.** Available, but the tightest pool on the platform,
  with top-tier users reporting exhaustion in 30–60 minutes. Separately, the tier with
  protective data-training terms (Enterprise) is the one where Claude is *not* offered, and
  there is no bring-your-own-key option — so no configuration gives both Claude and
  contractual data protection.
- **The Kṣaya Māsa branch is unexercised.** If one ever fires, treat it as unverified.
- **`Docs/CLAUDE_1.md` is actively harmful** if ingested. Mark it SUPERSEDED or delete it.
- **`scripts/gen_locales.py` destroys `te-en.json`** on its next run by fully overwriting a
  file that has since grown seven hand-authored namespaces. It also hardcodes an absolute
  `D:\` path. Do not run it as-is.
- **Something in this environment auto-stages new files.** Both documents written in this
  session appeared in the git index without an explicit `git add`, which is very likely how
  commit `064fee5` swept up 81 MB. Check `git status` before every commit.
