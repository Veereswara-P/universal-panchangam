# Review Register: Conflicts, Risks, and Decisions

Status: **Open; no conflict here is silently resolved**

## Documentation and implementation conflicts

| ID | Topic | Evidence / conflict | Risk | Proposed next action |
|---|---|---|---|---|
| D-01 | How limb values are produced | `Docs/vision.md` says tithi, nakṣatra, yoga, karana are dynamically calculated from Sun/Moon positions; project rules/code say TNY supplies tithi/nakṣatra/yoga endings and some other boundaries are calculated. | Rebuild could promise a calculation model it does not implement or cannot source. | Decide which values must be recomputed and identify authoritative sources before architecture lock. |
| D-02 | Architecture/database | `Docs/architecture.md` contains stale driver/layout claims; project rules specify PostgreSQL/asyncpg, current code, and service topology. | Wrong deployment and storage assumptions. | Treat architecture doc as historical; produce a new approved architecture after scope review. |
| D-03 | Data folder casing and documentation paths | README/docs refer to lowercase `docs`; repository uses `Docs`. | Case-sensitive deployment/build failures. | Use canonical paths in migration tooling and docs. |
| D-04 | Effective date range | Source files have different ranges; documentation gives multiple ranges and a practical intersection. | A global “supported dates” flag may misstate per-feature availability. | Compute a feature-level coverage matrix from parsed canonical rows. |
| D-05 | Time zones/clocks | Sunrise local time, lagna UTC, pāta UTC, source tables UT/TT. | Comparisons and UI labels can be off by timezone or ΔT. | Define typed time-scale contract for every field and API. |
| D-06 | Moonrise source | MONRS is fixed-station data and parser reportedly drops about 30%; current docs differ on whether it is the default. | Missing/wrong moonrise values across dates/locations. | Decide whether to omit, repair ingest, or compute from an approved ephemeris. |
| D-07 | Feature scope | Multi-tab BRD includes current functions and a large future backlog (studio, learning, notifications, etc.). | Rebuild scope expands before core users/features are validated. | Separate confirmed first release, later roadmap, and rejected ideas. |
| D-08 | Configurable festival catalog | Festival BRD is proposed, with editor/admin workflows not evidenced as implemented. | Prematurely building complex authoring/security surfaces. | Confirm need, editors, approval workflow, and source governance. |
| D-09 | Scraping | Scraper comparison is present, but scraped values should not be confused with canonical records. | Source trust and legal/availability issues. | Decide retain/remove; if retained, label and isolate external comparison data. |
| D-10 | Reviewer security/audit | Pāta verdict routes include a PUT, but route inventory alone does not establish authentication/authorization/audit adequacy. | Unauthorized or untraceable review changes. | Define identity, roles, audit fields, and deployment policy before exposing writes. |
| D-11 | Submodule recovery | Instructions describe frontend/mobile git submodules without `.gitmodules` or remotes; working tree currently contains frontend code. | Rebuild source/assets may not be reproducible from a fresh clone. | Decide source-of-truth ownership and archive/restore plan. |
| D-12 | Current defect ledger | `todo.md` reports spanning-anga missing-limb bug and several edge gaps. | Rebuilding around current output could encode known incorrect blanks. | Use defects as regression/acceptance cases; decide expected behavior with domain review. |

## Product decisions needed before requirements are baselined

| ID | Decision | Recommended framing |
|---|---|---|
| P-01 | Who is the first release for? | Choose one primary audience (daily user, publisher/priest, or internal reviewer) and define secondary users. |
| P-02 | Which existing features are valuable? | Mark every inventory row Keep / Change / Remove / Investigate; capture what specifically is liked. |
| P-03 | Geography and tradition | Define initial locations, Telugu regional tradition(s), calendar method, and whether arbitrary coordinates are supported. |
| P-04 | Data acquisition | Decide supplied yearly tables vs generated ephemeris vs hybrid; approve sources, licenses, refresh/correction process. |
| P-05 | Dynamic vs tabulated limbs | Set authoritative computation policy per field; do not infer from marketing copy. |
| P-06 | Languages and formats | Confirm Telugu, romanized Telugu, English; numeral style, time notation, printable page size, CSV/PDF/XLSX needs. |
| P-07 | Accounts/admin | Decide whether public users need accounts and whether internal author/editor/reviewer roles are required. |
| P-08 | Deployment and availability | Select hosting, supported browsers, user/load expectation, availability and performance objectives. |
| P-09 | Festival catalog | Static curated list, rule-driven calculation, admin editor, or phases of these? |
| P-10 | Rebuild strategy | Greenfield replacement with read-only reference access to Project 1; define when/if old system is retired. |

## Technical and domain risks

- A rule can be implemented correctly in code but wrong for the selected regional tradition; require domain sign-off and named fixtures.
- A single “date coverage” range hides missing dependencies; return field-level coverage.
- Source tables may have licensing/provenance constraints that are not captured in code.
- Interpolation algorithms and clock assumptions are currently distributed across modules and have known mismatches; centralize contracts.
- Numeric agreement against another source is not validation unless the source is independent and time-basis aligned.
- The current codebase and tests are not a clean golden master; classify fixture authority before using it for acceptance.
- Existing database models have pipeline/service drift. Do not port both schemas without reconciliation.
- Locale dictionaries may be incomplete or use inconsistent transliteration/spelling mappings.

## Evidence checklist before freezing requirements

- Exact frontend user flows and feature usage/value from the product owner.
- OpenAPI route schemas plus actual frontend route usage.
- Fresh database schema and representative rows from a reproducible seed.
- Parser coverage, row counts, malformed/dropped-row report, and source provenance/licenses.
- Field-level source/formula map for the daily Panchangam payload.
- Defect/regression list with domain-approved expected outcomes.
- Accessibility and print samples from actual target users.
