# Product Requirements Baseline

Status: **Draft for review**  
Requirement IDs are stable references for discussion; priorities are provisional.

## Product objective

Help users consult a trustworthy Panchangam for a chosen date and location, understand the source and calendar context of displayed values, and produce useful localized and printable calendar outputs. Provide a separate review experience for domain/astronomy users where appropriate.

## Candidate user groups

1. **Daily user:** wants a quick localized Panchangam and useful timings for a date/location.
2. **Priest/calendar publisher:** needs dependable day assignment, festival context, and printable output.
3. **Domain reviewer:** validates traditional interpretation and event classification.
4. **Astronomy/data reviewer:** traces values to source rows, source time scales, and formulas.
5. **Catalog editor/admin:** maintains festival definitions and translations, if configurable festival management is approved.

These roles are inferred from existing BRDs; confirm actual users and whether accounts/roles are needed.

## Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | A user can select a date and see a daily Panchangam response for a supported date. | Must |
| FR-02 | A user can select or configure an observer location; location-dependent values identify the location used. | Must |
| FR-03 | Unsupported dates are clearly identified; the system never fills unavailable astronomical data with guesses or unmarked extrapolation. | Must |
| FR-04 | Daily view presents applicable calendar limbs, sunrise/sunset, periods, masa/paksha/year context, and available festival information. Exact field list is pending domain review. | Must |
| FR-05 | Events are assigned to the correct sunrise-to-next-sunrise day where the tradition requires it, including post-midnight clock rendering. | Must |
| FR-06 | Users can navigate day/month and any approved date range without entering unsupported data silently. | Must |
| FR-07 | Supported astronomical/transit views can display positions and ingress events with convention and source context. | Should |
| FR-08 | Approved pāta events can be explored with source series and reviewer decisions where a reviewer workflow is retained. | Should |
| FR-09 | Users can view lagna periods for a selected date/location if the feature is retained. | Should |
| FR-10 | Users can view festival dates and the rule/explanation behind each result; dynamic rule authoring is a separate approval decision. | Should |
| FR-11 | UI supports Telugu, Romanized Telugu, and English, including localized domain names and numerals according to user preference. | Must |
| FR-12 | Users can print/export approved daily, month/calendar, or event views in agreed formats. | Should |
| FR-13 | Reviewer/admin mutations are authenticated, authorized, and auditable before any public review workflow is exposed. | Must if review/admin retained |
| FR-14 | Technical reviewers can inspect source/provenance and coverage for displayed values. | Should |
| FR-15 | Scraped third-party comparisons are clearly labeled as comparisons and never override canonical output without an explicit approved source policy. | Should if scraper retained |

## User stories and acceptance examples

### Daily lookup

**As a daily user,** I want to choose a date and location and see the relevant Panchangam in my language, so I can use it for the day.

- Given a supported date and complete inputs, the page displays data and identifies the selected location.
- Given a date outside required source coverage, the app displays an unavailable/partial-data explanation and identifies affected fields.
- Given an anga ending after midnight but before the next sunrise, its displayed time belongs to the prior Savana day and carries an unambiguous next-day indication.
- A missing limb is never rendered as a valid blank value without a status or explanation.

### Localization

**As a Telugu, Romanized Telugu, or English user,** I want the same data and functions in my selected language.

- All static UI text uses locale catalogues.
- Domain values have reconciled localized names; unknown values are surfaced to QA rather than silently leaking raw internal keys.
- Changing locale does not change calculated values.

### Data trust

**As a reviewer,** I want to trace a displayed value to its input source, time basis, and formula.

- Each calculated/output field has a provenance contract identifying direct source, derived formula, or pre-tabulated event.
- Source coverage and partial dependencies are inspectable.
- Any comparison source is distinguishable from the canonical result.

### Print/export

**As a publisher,** I want readable print output that matches the selected date range, location, and locale.

- Print output includes date/location/calendar context and handles long names/times without clipping in agreed page formats.
- Export encoding, file formats, and month/day layouts are fixed during product review.

### Review workflow (conditional)

**As an authorized reviewer,** I want to inspect an event and record a decision with an audit trail.

- Anonymous users cannot mutate verdicts.
- A verdict records actor, timestamp, event/source version, decision, and optional explanation.
- The UI shows pending/approved/rejected status and prevents stale review against changed source data.

## Non-functional requirements (targets to confirm)

- **Correctness/provenance:** every served astronomical value maps to an approved source row or documented formula; unsupported data is explicit.
- **Time correctness:** every timestamp carries an explicit time basis and observer timezone; no ambiguous clock strings in API contracts.
- **Localization:** no user-facing static string is hardcoded in a component.
- **Accessibility:** keyboard use, focus visibility, screen-reader labels, and contrast meet the selected WCAG target (recommend WCAG 2.2 AA; confirm).
- **Performance:** agree p95 API and page-render targets after user volume and hosting are known; the existing BRD's 2-second tab target is a proposal, not a validated SLO.
- **Reliability:** health/liveness is distinct from dependency readiness; database/source failures produce meaningful service states.
- **Security:** protect admin/reviewer mutations, validate coordinates/date ranges, restrict CORS in production, keep secrets out of source, and log auditable mutations.
- **Maintainability:** typed API contracts, versioned data schemas, reproducible parser runs, immutable data releases, migrations, and regression fixtures.

## Out of scope for first rebuild increment (proposed)

- Native mobile app.
- Arbitrary user-entered executable formulas.
- Payment/booking/social features.
- Broad “astrology studio” or learning platform backlog items until prioritized by users.
- Unverified web-scraped data as canonical output.
- Extrapolation beyond approved source coverage.

## Definition of ready for a feature

Feature has a named user and outcome, approved behavior and edge cases, source/provenance contract, locale content requirements, acceptance examples, dependencies, and an explicit Keep/Change/Remove decision. Astronomy-sensitive rules also have domain sign-off and reference data/fixtures.
