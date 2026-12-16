# Business Requirements Document: Configurable Panchanga Festivals

**Status:** Proposed  
**Product:** Universal Almanac / Panchangam  
**Audience:** Product, design, frontend, backend, astronomy/data, localization, and QA teams

## 1. Purpose

Convert the current static festival catalog into a persisted, localized, rule-driven system. Authorized users must be able to add festivals, edit calculation rules, manage translations, preview dates, and publish changes without changing source code.

The public catalog must show each festival's next valid occurrence dynamically, for example:

```text
వైశాఖ అమావాస్య                         30-05-2027
```

Dates must come from Panchanga/astronomical data. The system must never guess a date when the source data is unavailable.

## 2. Goals

- Provide a complete searchable catalog of festivals, tithis, vratas, jayantis, solar events, astronomical events, temple utsavams, pitru observances, and regional events.
- Calculate occurrence dates for the selected location, calendar tradition, and date range.
- Distinguish similar but different events, especially Sankramaṇa, Ayana, Viṣuva, and lunar-tithi events.
- Support Telugu, Romanized Telugu, English, and future locale files without component-level language branches.
- Give editors a safe UI for creating and maintaining festival definitions.
- Preserve calculation source, rule version, location, and audit history.

## 3. Scope

### Included

- Festival catalog cards, search, categories, filters, and next-date display.
- Festival information dialog explaining the date rule.
- Admin/editor create, edit, validate, preview, publish, archive, and restore workflows.
- Structured rule builder.
- Location-aware and sunrise-aware calculations.
- Calendar-system selection: Chāndramāna, Sauramāna, Gregorian, and Vedic where supported.
- Translation management and localized exports.
- Version history and audit records.

### Excluded from the first release

- Arbitrary executable formulas entered by users.
- Unverified automatic dates from third-party websites.
- Replacing the astronomical calculation engine.
- Public voting or social editing.

## 4. Users and Permissions

### Visitor

Can browse, search, filter, select language/location, view rules, view next occurrences, and export visible data.

### Editor

Can create drafts, edit translations/rules, validate definitions, preview dates, and submit changes for review.

### Administrator

Can publish, archive, restore, manage categories/rule types/locales, approve manual dates, and inspect audit history.

## 5. Catalog Taxonomy

- Deity / Jayanti
- Tithi Special
- Vrata
- Nakshatra Event
- Solar Event
- Astronomical Event
- Pitru
- Temple Utsavam
- Sacred Bath / Punya Kala
- Regional Festival

### Solar-event rule

The following are separate concepts:

- Twelve Rāśi Saṅkramaṇas: Meṣa through Mīna.
- Uttarāyaṇa.
- Dakṣiṇāyana.
- Viṣuva/equinox observances where supported.

The catalog must not create an Ayana event for every zodiac sign. A sign ingress is not automatically an Ayana.

## 6. Festival Card Requirements

Each card shall display:

- Localized name.
- Category and rule type.
- Lunar month or solar sign when applicable.
- Next valid occurrence as `DD-MM-YYYY`.
- An accessible information button in the upper-right corner.
- Stable ID.
- Loading, unavailable, and error states where applicable.

The date must be inline with the title on wide screens and wrap cleanly on narrow screens.

## 7. Supported Rule Types

### Lunar tithi

Month, tithi number, paksha, adhika-month behavior, and optional tradition/variant.

Examples: Vaiśākha Amāvāsyā, Chaitra Śukla Navamī.

### Ekādaśī

Tithi, lunar month if specific, tradition, and optional parāṇa rule.

### Solar ingress

Target nirāyaṇa rāśi and the ingress boundary at the start of that sign. Each Sankramaṇa has its own ID, such as `mesha-sankramana`.

### Ayana

Independent rule for Uttarāyaṇa or Dakṣiṇāyana. It must not be generated for every sign.

### Nakshatra

Nakshatra, optional pāda, optional tithi/month, and sunrise-day behavior.

### Fixed Gregorian date

Month/day, year exception, and region.

### Weekday occurrence

Month or lunar month, weekday, and occurrence number.

### Astronomical event

Event type, bodies, visibility location, source, and precision requirements.

### Manual date

Allowed only when no supported calculation exists. Requires source, region, editor, reason, and review status.

## 8. Dynamic Calculation Requirements

Inputs:

- Structured festival rule.
- Observer latitude/longitude and location name.
- Calendar system/tradition.
- Requested start/end date or year.
- Available Panchanga and astronomical source data.

Process:

1. Resolve the selected location.
2. Load the relevant daily or astronomical records.
3. Evaluate the rule.
4. Apply local sunrise/day-boundary rules.
5. Return the first occurrence at or after the requested start date.
6. Return every occurrence for a selected range.
7. Return `unavailable` when the source range does not cover the request.

Integrity rules:

- Never extrapolate beyond authoritative data.
- Never mix tropical and nirāyaṇa longitudes.
- Never silently substitute a different calendar tradition.
- Include calculation version and source in the result.
- Changing location or rule version invalidates cached results.

## 9. Information Dialog

The `i` button shall open a keyboard-accessible modal containing:

- Festival name and stable ID.
- Rule type and human-readable explanation.
- Required tithi/month/sign/nakshatra inputs.
- Calendar system and tradition.
- Location and sunrise dependence.
- Data source and coverage window.
- Calculation version and last calculated time.
- Manual/unavailable warning when applicable.

Example for Vaiśākha Amāvāsyā:

```text
Month: Vaiśākha
Tithi: Amāvāsyā
Paksha: end-of-lunar-month condition
Day assignment: selected location's sunrise day
Source: Panchanga lunar-month and tithi data
```

## 10. Admin UI

### Festival list

- Search by name, ID, category, rule type, or status.
- Filter draft, review, published, archived, and validation-error records.
- Sort by name, updated time, category, or next occurrence.
- Duplicate an existing festival.

### Festival editor

Fields:

- Stable ID.
- Category and rule type.
- Enabled/status/priority.
- Locale translations.
- Structured rule fields.
- Source notes and references.

Actions:

- Save draft.
- Validate.
- Preview occurrences.
- Submit for review.
- Publish, archive, or restore.

### Validation

Reject unknown rule types, missing required fields, duplicate IDs, invalid tithis/months, unsupported bodies, manual dates without sources, and invalid Ayana assignments.

## 11. Localization

- All visible UI text comes from locale files.
- Festival names, descriptions, rule explanations, country names, and city names are localized data.
- Fallback order is requested locale, configured fallback, canonical source name.
- No `isTe ? ... : ...` branches in components.
- Adding a language requires locale data, not component changes.
- CSV exports use the selected locale and UTF-8 BOM.

## 12. Location

- Preset country/city names use locale data.
- Custom latitude/longitude supports N/S and E/W.
- Auto-detected places can be saved as custom locations if absent from presets.
- Every occurrence request includes location coordinates.
- Location changes clear stale occurrence results.

## 13. Proposed Data Model

### `festivals`

```text
id, category_id, rule_type, enabled, priority,
status (draft|review|published|archived), version,
created_at, updated_at
```

### `festival_translations`

```text
festival_id, locale, name, short_name,
description, rule_explanation
```

### `festival_rules`

```text
festival_id, rule_config_json, source_type, source_reference
```

### `festival_occurrences`

```text
festival_id, date, time, location_id, calendar_system,
calculation_version, status (calculated|unavailable|manual)
```

### `audit_log`

```text
entity_type, entity_id, action, actor_id,
before_json, after_json, created_at
```

## 14. Proposed API

```text
GET  /api/v1/festivals
GET  /api/v1/festivals/{id}
POST /api/v1/festivals
PUT  /api/v1/festivals/{id}
POST /api/v1/festivals/{id}/validate
POST /api/v1/festivals/{id}/preview
POST /api/v1/festivals/{id}/publish
POST /api/v1/festivals/{id}/archive
GET  /api/v1/festivals/{id}/occurrences
GET  /api/v1/festivals/next
```

`/next` accepts `festival_id`, `from_date`, `to_date`, `calendar_system`, `latitude`, `longitude`, and `locale`.

## 15. Performance and UX

- Catalog metadata renders before long calculations finish.
- Occurrences calculate in batches, not one full-year request per card.
- Cache keys include festival version, date range, location, calendar system, and engine version.
- Modals scroll internally on phones and tablets.
- All controls are keyboard accessible with visible focus states.
- Date status is explicit: loading, calculated, unavailable, or error.

## 16. Migration Plan

1. Export the existing static catalog to migration JSON.
2. Normalize IDs, categories, and rule types.
3. Split combined Solar entries into separate Sankramaṇa and Ayana records.
4. Add Telugu, Romanized Telugu, and English translations.
5. Validate rules against the available data window.
6. Add read APIs and switch the catalog to persisted data.
7. Add editor and publish workflows.
8. Keep the static catalog as a temporary read-only fallback.

## 17. Testing and Acceptance

### Required tests

- Every rule type and invalid-rule validation.
- Tithi/month/paksha matching.
- Adhika-month behavior.
- Solar ingress boundary calculation.
- Ayana and Viṣuva classification.
- Sunrise-day and location behavior.
- Locale fallback and CSV encoding.
- Cache invalidation after rule/location changes.

### Acceptance scenarios

1. Vaiśākha Amāvāsyā shows the next calculated date in `DD-MM-YYYY`.
2. Changing location recalculates the displayed date.
3. An editor creates a lunar-tithi festival and previews occurrences.
4. An administrator publishes it and visitors see it.
5. Missing source data shows unavailable, never a guessed date.
6. `mesha-sankramana` is separate from Uttarāyaṇa and from any invalid “Mesha Ayana” record.
7. Switching locale updates names, countries, cities, rule descriptions, and exports.

## 18. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| Regional traditions differ | Store tradition and variant explicitly. |
| Source data ends | Return unavailable; do not extrapolate. |
| Similar names hide different events | Stable IDs and separate rules. |
| Unsafe editor formulas | Controlled rule builder and server validation. |
| Translation gaps | Locale completeness checks and fallback. |
| Stale dates | Versioned cache keys and invalidation. |

## 19. Definition of Done

The feature is complete when festivals are persisted, editable through the UI, localized, validated, versioned, dynamically calculated from Panchanga data, location-aware, auditable, and covered by rule/calculation tests. No astronomical date may be fabricated outside the authoritative data range.
