# Proposed Target-System Design and Delivery Plan

Status: **Recommendation for review; not an implementation commitment**

## Product approach

Build a focused, modular Panchangam product in increments. Keep the first release centered on location-aware daily lookup, trustworthy source coverage, Telugu/Romanized Telugu/English presentation, date navigation, and the specific print/export output users value. Add transits, pāta review, lagna, configurable festivals, and research tools only after their users and acceptance criteria are confirmed.

Use a hybrid SDLC: spec-first for domain rules and public contracts; iterative delivery for UI/product learning; test-first for calculation boundaries and known regressions; continuous integration and reproducible data releases for delivery quality. This avoids requiring a massive complete specification before the first useful increment while protecting high-risk astronomy decisions.

## Proposed logical architecture

```text
Web client
  ├── localized daily/calendar/print experiences
  └── typed API client
          ↓
Versioned application API
  ├── query/use-case layer
  ├── calculation/domain modules
  └── provenance/coverage service
          ↓
Versioned data access
  ├── immutable raw source artifacts + checksums
  ├── validated normalized ephemeris/almanac datasets
  └── PostgreSQL for indexed query and review metadata

Offline data release pipeline: source → parser → validation/report → signed/versioned dataset → database load
```

Keep domain calculations independent of HTTP, database sessions, and UI localization. API boundary translates typed domain results to stable schemas. Every dataset is a versioned release; raw source artifacts remain immutable. Database loads should be idempotent and transactional, replacing append-only reruns.

## Design recommendations

1. **Start as a modular monolith** unless scale/team boundaries show a real need for independently deployed services. Current microservice-like pieces add operational surface without clear benefit.
2. **Use explicit contracts:** OpenAPI for HTTP; versioned source schemas; typed units, coordinates, and time scales internally. Avoid generic floats and ambiguous timestamp strings.
3. **Separate canonical calculation from external comparison:** scraped observations are a labeled reviewer aid and cannot silently feed the canonical result.
4. **Model coverage per field and dependency:** a daily response may be partly available; explain which section is absent and why.
5. **Make provenance first-class:** attach source/data release and engine version to results and reviewer decisions.
6. **Use a clean location/time model:** coordinates, IANA timezone, locale, regional tradition, and observer elevation (if needed) are explicit inputs; define which outputs are location invariant.
7. **Protect editorial writes:** authenticated roles, authorization, append-only audit events, optimistic concurrency/version checks, and review before publish.
8. **Make localization data-driven:** locale catalogs for interface and domain names, with lint/checks for missing keys and untranslated backend enums.
9. **Keep export as a defined product feature:** agree page formats/layouts and use visual QA fixtures for print output.
10. **Retire old app only after parity sign-off:** old app remains reference until critical user journeys pass against approved acceptance examples and users approve transition.

## Suggested project lifecycle (SDLC)

### Phase 0 — Discovery and baseline (current task)

- Approve feature inventory dispositions and first target users.
- Resolve P-01 through P-10 in the review register.
- Audit code paths, API payloads, source coverage/quality, current UI workflows, and deployment.
- Produce authoritative requirements, glossary, traceability matrix, and defect list.

### Phase 1 — Product/domain specification

- User journeys and low-fidelity screens for the first release.
- Field-level daily payload contract and source/formula/provenance matrix.
- Astronomy decision records for conventions and disputed calculations.
- Acceptance examples from domain experts, including edge dates and unsupported coverage.
- Non-functional targets and security/accessibility requirements.

### Phase 2 — Architecture and data proof

- Compare source options and establish license/provenance.
- Prototype one vertical slice: ingest a small representative dataset, validate it, calculate/render one daily view, and report gaps.
- Select stack/hosting based on constraints; finalize schema, API contract, ADRs, and migration plan.
- Establish observability, CI, test strategy, dependency policy, backup/restore, and data-release rollback.

### Phase 3 — Incremental implementation

Deliver thin vertical slices, each with a written spec and acceptance checks:

1. Data release pipeline and coverage API.
2. Location/date selection and daily Panchangam core.
3. Locale support and user-facing unavailable/partial states.
4. Calendar navigation and approved print/export.
5. Prioritized secondary capabilities (transits, festivals, lagna, pāta) as separate increments.
6. Admin/review workflows only after identity and audit requirements are ready.

### Phase 4 — Verification and launch

- Independent domain review on agreed dates/locations and source basis.
- Regression, API contract, parser/data integrity, accessibility, performance, security, and print QA.
- Parallel-run comparison and migration rehearsal; document discrepancies, don't hide them.
- User acceptance and release sign-off, backup/rollback rehearsal, monitoring and support plan.

## Quality gates for every increment

- Spec and acceptance examples reviewed before coding for domain-sensitive changes.
- Calculation boundary and regression cases verified against source-backed fixtures.
- Parser/data changes produce row counts, coverage, warnings, and reproducible dataset version.
- API schemas and frontend types agree; backward-compatibility is intentional.
- Locale completeness and accessibility checks pass for touched screens.
- No unknown source gap is converted to a plausible-looking value.
- Release notes identify changed rules, data versions, and known limitations.

## Suggested first implementation slice after review

Do not choose a broad rewrite first. After scope decisions, implement one vertical slice for a known supported date and a selected location: ingest the required versioned inputs, expose provenance/coverage with the daily result, render it in one locale and then all approved locales, and validate the output with a domain-reviewed fixture. This will test the data architecture and trust model before expensive secondary features are built.
