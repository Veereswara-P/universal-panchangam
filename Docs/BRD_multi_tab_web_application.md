# Business Requirements Document

## Universal Panchangam Multi-Tab Web Application

| Document Attribute | Value |
|---|---|
| Document Type | Business Requirements Document (BRD) |
| Product | Universal Panchangam Web Application |
| Version | 1.0 |
| Date | 2026-10-07 |
| Prepared For | Business stakeholders, product owners, engineering, QA, operations, compliance |
| Primary Pilot Window | 2027-03-28 to 2028-04-11 clean data window |
| Primary Locales | Telugu, Romanised Telugu, English |

---

## 1. Executive Summary

### 1.1 Business Goals

The Universal Panchangam web application will provide a reliable, multilingual, printable, and interactive drik-siddhanta almanac experience for Telugu-speaking and English-speaking users. The product will combine traditional Panchangam presentation with real astronomical source data, offering daily Panchangam details, planetary transits, lagna periods, pata events, festival context, and administrative verification workflows through a multi-tab browser interface.

The business goal is to establish a trusted digital Panchangam platform that can serve individual users, priests, calendar publishers, temple administrators, researchers, and internal verification teams. The application must make complex astronomical and calendrical calculations understandable without compromising the traceability of the source data.

### 1.2 Scope

The web application will expose multiple top-level tabs for daily Panchangam lookup, calendar exploration, planetary transits, pata review, lagna periods, source-data inspection, print/export, localization, and administration. The application will consume the Panchangam backend APIs, display translated domain terms, provide printable views, and support verification workflows for computed astronomical events.

The initial production scope is limited to the available pilot data window. Dates outside the supported range must be handled explicitly with user-facing messages rather than fabricated or extrapolated values.

### 1.3 Expected Outcomes

| Outcome | Description |
|---|---|
| Trusted daily Panchangam | Users can retrieve accurate daily Panchangam details for covered dates. |
| Multilingual access | Telugu, romanised Telugu, and English users can navigate the same data. |
| Reviewable astronomical events | Internal reviewers can inspect and verify pata events and source series. |
| Printable output | Users can generate clean day, month, and event print layouts. |
| Transparent calculations | Technical users can trace displayed values to APIs, source files, and documented formulas. |
| Reduced manual effort | Calendar publishers and administrators can avoid repeated manual lookup and formatting. |

### 1.4 Business Benefits

The application will improve trust, consistency, and operational efficiency by centralising Panchangam data access. It will reduce dependency on manually maintained spreadsheets or static documents, improve reviewability of sensitive calculations, and create a scalable foundation for future yearly datasets, additional locales, mobile applications, and subscription-based calendar services.

---

## 2. Scope & Objectives

### 2.1 In-Scope Items

| Area | Requirement |
|---|---|
| Daily Panchangam | Display tithi, nakshatra, yoga, karana, sunrise, sunset, rahu kalam, yamaganda, gulika, masa, paksha, samvatsara, and related day metadata. |
| Calendar Navigation | Day, week, and month navigation within the supported data range. |
| Planetary Transits | Display nirayana planetary positions, rasi transitions, nakshatra and pada ingress events where supported. |
| Pata Events | List, inspect, compare, and verify kranti-samya pata events. |
| Lagna | Display ascendant periods for selected date and location context. |
| Localization | Support Telugu, romanised Telugu, and English UI labels and domain values. |
| Print/Export | Provide printable layouts for day view, month view, and selected event tables. |
| Source Inspection | Show source-data provenance, timestamp basis, supported date ranges, and API diagnostics. |
| Administration | Provide reviewer sign-off for pata events and audit history for administrative actions. |
| API Integration | Integrate with the Panchangam backend and consume route-specific payloads. |
| Error Handling | Show clear empty, loading, out-of-range, and API-failure states. |

### 2.2 Out-of-Scope Items

| Area | Exclusion |
|---|---|
| Data beyond pilot range | No invented or extrapolated astronomical values outside the source-data coverage. |
| Native mobile app | Native iOS/Android applications are not part of this BRD. |
| User-generated astronomical corrections | End users cannot override source calculations. |
| Payment processing | PCI-scoped checkout and subscriptions are excluded from this release. |
| Live temple booking | Muhurtham booking, temple inventory, and service scheduling are excluded. |
| Dynamic moonrise replacement | Superseding dynamic moonrise computation is not included unless a separate calculation engine is delivered. |
| Public exposure of protected matrices | Precession-nutation matrix coefficients must not be exposed in public API responses. |

### 2.3 Objectives

1. Provide a complete multi-tab web interface for daily and event-based Panchangam exploration.
2. Ensure every displayed astronomical value is traceable to an approved API, parsed source file, database record, or documented formula.
3. Support business users through printable views and non-technical narratives.
4. Support technical reviewers through diagnostics, source attribution, and verification tools.
5. Maintain high reliability for read-heavy usage during calendar publication and festival lookup periods.

### 2.4 Success Criteria

| Criterion | Target |
|---|---|
| Covered date retrieval | 99% of valid supported-date lookups return a complete or explicitly qualified response. |
| Out-of-range handling | 100% of unsupported dates show a clear message and do not fabricate data. |
| Localization coverage | 100% of static UI text is translated through locale catalogues. |
| API traceability | 100% of displayed calculated tabs identify the backing API route and calculation source. |
| Print usability | 95% of sampled day and month print views pass visual QA without text overflow. |
| Reviewer workflow | 100% of pata verification actions create auditable records. |

### 2.5 Key Performance Indicators

| KPI | Measurement | Target |
|---|---|---|
| Daily active users | Unique users opening at least one Panchangam date | Business-defined after launch |
| Successful lookups | Successful `/daily-panchang` responses divided by total lookup attempts | >= 98% for supported dates |
| Average tab load time | Browser measurement from tab click to fully rendered content | <= 2.0 seconds on broadband |
| API error rate | 5xx responses divided by total API requests | <= 1% outside planned maintenance |
| Print/export completion | Completed print/export actions divided by attempts | >= 95% |
| Reviewer completion | Verified pata events divided by events requiring review | 100% before publication |
| Localization defects | Reported untranslated UI strings per release | 0 critical, <= 5 minor |

---

## 3. Stakeholder Mapping

### 3.1 Stakeholder Matrix

| Stakeholder | Role | Responsibilities | Primary Needs |
|---|---|---|---|
| Product Owner | Business owner | Defines roadmap, prioritizes scope, approves release readiness | Clear feature status and business validation |
| Panchangam Domain Expert | Calendar authority | Validates interpretation of tithi, nakshatra, yoga, karana, masa, pata, and festival rules | Correct traditional representation |
| Astronomical Data Engineer | Source and calculation owner | Maintains source parsing, formulas, data provenance, and computation correctness | Traceable calculations and testable assumptions |
| Backend Engineering Team | API owner | Builds and maintains FastAPI routes, database access, calculation modules, and uptime | Stable contracts and clear load expectations |
| Frontend Engineering Team | Web app owner | Implements tabs, localization, data rendering, state management, print layouts | API contracts and design requirements |
| QA Team | Validation owner | Tests functional flows, cross-browser behavior, localization, print output, and regression cases | Acceptance criteria and test datasets |
| DevOps/SRE | Operations owner | Deploys services, monitors uptime, scales infrastructure, manages incidents | Observability and deployment constraints |
| Compliance/Security | Governance owner | Reviews authentication, encryption, audit logging, privacy, GDPR, and PCI boundaries | Evidence of controls and data minimization |
| Internal Reviewer | Pata verification user | Reviews pata events and approves or rejects computed classifications | Fast comparison tools and audit trail |
| Calendar Publisher | Business user | Generates printable almanac outputs and publication-ready day/month views | Reliable print/export and consistent formatting |
| General End User | Public user | Looks up daily Panchangam and event timings | Fast, clear, localized experience |

### 3.2 RACI Overview

| Activity | Product Owner | Domain Expert | Data Engineer | Backend | Frontend | QA | DevOps | Security |
|---|---|---|---|---|---|---|---|---|
| Define business scope | A | C | C | C | C | C | I | I |
| Confirm formulas | C | A | R | C | I | C | I | I |
| Build APIs | I | C | C | R/A | C | C | I | C |
| Build web tabs | C | C | I | C | R/A | C | I | C |
| Validate release | A | R | R | R | R | R | C | C |
| Deploy and monitor | I | I | I | C | C | C | R/A | C |
| Security review | C | I | I | C | C | C | C | R/A |

Legend: R = Responsible, A = Accountable, C = Consulted, I = Informed.

---

## 4. Functional Requirements

### 4.1 Application Navigation Model

The application shall use a multi-tab layout with persistent top-level navigation and contextual sub-tabs. The selected locale, selected date, location context, and display preferences shall persist across tabs where applicable.

#### 4.1.1 Top-Level Tabs

| Tab ID | Tab Name | Purpose |
|---|---|---|
| T1 | Dashboard | Quick summary of selected date and high-priority Panchangam fields |
| T2 | Daily Panchangam | Detailed daily almanac view |
| T3 | Calendar | Month and range navigation |
| T4 | Planetary Transits | Planetary positions, rasi, nakshatra, and ingress events |
| T5 | Pata Events | Pata calculation review, event windows, and verification |
| T6 | Lagna | Ascendant periods for the selected date |
| T7 | Source Data | API diagnostics and source provenance |
| T8 | Print & Export | Publication-ready layouts and export controls |
| T9 | Administration | Review, audit, localization, and operational controls |

### 4.2 Detailed Tab and Sub-Tab Structure

#### 4.2.1 T1 Dashboard

| Sub-Tab | Description | Primary Users |
|---|---|---|
| Today Summary | Displays selected date, weekday, sunrise, sunset, tithi, nakshatra, yoga, masa, paksha | General users |
| Highlights | Displays rahu kalam, yamaganda, gulika, varjyam, amrita where available | General users |
| Data Status | Shows data-range coverage and source availability | Reviewers, support |

API mapping:

| Action | API Call | Trigger |
|---|---|---|
| Load selected date summary | `GET /api/v1/daily-panchang/{date}` | Initial tab load, date change, locale change for relabeling |
| Health check | `GET /health` | Application startup, retry after failure |

Webhook triggers:

| Trigger | Webhook Event | Payload Summary |
|---|---|---|
| Repeated API failure | `app.api_failure_detected` | Route, date, status, client timestamp |
| Out-of-range lookup | `app.unsupported_date_requested` | Requested date, locale, tab |

User stories:

1. As a general user, I want to open the application and immediately see the Panchangam summary for a selected date so that I can make quick daily decisions.
2. As a support user, I want to see whether the selected date is within the supported source range so that I can explain missing data.

#### 4.2.2 T2 Daily Panchangam

| Sub-Tab | Description |
|---|---|
| Panchanga Limbs | Tithi, nakshatra, yoga, karana, vara, paksha |
| Day Timings | Sunrise, sunset, dina pramanam, moonrise/moonset when available |
| Auspicious/Inauspicious Periods | Rahu kalam, yamaganda, gulika, varjyam, amrita |
| Masa & Year | Lunar month, saura masa, samvatsara, ayana, ritu |
| Detail Trace | Source routes, calculation notes, and timestamp basis |

API mapping:

| Sub-Tab | API Call | Trigger | Notes |
|---|---|---|---|
| Panchanga Limbs | `GET /api/v1/daily-panchang/{date}` | Date selection | Uses pre-tabulated TNY values where applicable |
| Day Timings | `GET /api/v1/sun-times?start_date={date}&end_date={date}` | Sub-tab open or refresh | Sunrise/sunset returned in IST |
| Moon Timing | `GET /api/v1/moon/{date}` | Day Timings open | May be unavailable for some dates |
| Raw TNY | `GET /api/v1/tny/{date}` | Detail Trace open | Full Julian Date convention |
| Ephemeris | `GET /api/v1/ephemeris/{date}` | Detail Trace open | Truncated Julian Date convention |

Webhook triggers:

| Trigger | Webhook Event | Use |
|---|---|---|
| User exports daily details | `export.daily_panchang_requested` | Audit usage and business analytics |
| Missing moon timing | `data.moon_timing_missing` | Operational data-quality review |

Calculations:

| Calculation | Formula / Rule |
|---|---|
| Ghatika conversion | `ghatika = hours_since_sunrise / 0.4` |
| Next-day end time display | If `anga_end_hour < sunrise_hour`, render `anga_end_hour + 24` with next-day suffix |
| Varjyam offset | `ratio = (nakshatra_duration_hours * 2.5) / 60`; `offset_hours = table_ghati * ratio * 0.4` |
| Amrita offset | Same duration-scaling pattern using the independent amrita offset table |
| Nirayana from tropical | `nirayana_longitude = (tropical_longitude - ayanamsha) mod 360` only for tropical streams |

Data flow:

```text
User selects date
  -> Frontend validates ISO date and supported display range
  -> Daily Panchangam API request
  -> Backend queries seeded PostgreSQL records and calculation modules
  -> Backend returns localized-neutral domain keys and numeric timings
  -> Frontend maps static UI through locale catalogues
  -> Frontend maps domain values through Data namespace
  -> User sees formatted day view and optional source trace
```

User stories:

1. As a devotee, I want to view tithi, nakshatra, rahu kalam, and sunrise for a date so that I can plan daily activities.
2. As a publisher, I want next-day anga end times shown clearly so that printed output is not misleading.
3. As a reviewer, I want to see whether a field came from TNY, POS.OUT, GLONPT, RAHU.txt, or a formula so that I can validate provenance.

#### 4.2.3 T3 Calendar

| Sub-Tab | Description |
|---|---|
| Month View | Calendar grid showing primary Panchangam markers |
| Week View | Seven-day comparative layout |
| Date Search | Direct date picker and range validation |
| Festival Markers | Optional markers for configured festival rules when available |

API mapping:

| Sub-Tab | API Call | Trigger |
|---|---|---|
| Month View | `GET /api/v1/daily-panchang/{date}` for visible dates | Month open, month navigation |
| Week View | `GET /api/v1/daily-panchang/{date}` for seven dates | Week open, date navigation |
| Sun Times Range | `GET /api/v1/sun-times?start_date={start}&end_date={end}` | Month or week open |

Webhook triggers:

| Trigger | Webhook Event |
|---|---|
| User navigates beyond data range | `calendar.range_boundary_hit` |
| Bulk month load partial failure | `calendar.partial_data_failure` |

Calculations:

| Calculation | Description |
|---|---|
| Calendar cell status | `complete`, `partial`, `out_of_range`, or `api_error` based on route responses |
| Month completion ratio | `complete_supported_days / total_supported_days_in_visible_month` |

Data flow:

```text
Month selected
  -> Frontend builds visible date list
  -> Frontend requests daily Panchangam per supported date
  -> Frontend requests bulk sun times for same range
  -> Responses are normalized into calendar-cell records
  -> UI displays summary markers, warnings, and click-through detail
```

User stories:

1. As a calendar publisher, I want a month view with key Panchangam markers so that I can review publication layout.
2. As a user, I want unavailable dates disabled so that I do not mistake missing data for blank values.

#### 4.2.4 T4 Planetary Transits

| Sub-Tab | Description |
|---|---|
| Daily Positions | Displays planetary longitudes by date |
| Rasi Transits | Lists rasi changes |
| Nakshatra Ingress | Lists nakshatra and pada ingress events where history is available |
| Rahu/Ketu | Displays true node and derived Ketu positions |
| Technical Trace | Shows tropical/nirayana basis and ayanamsha source |

API mapping:

| Sub-Tab | API Call | Trigger | Notes |
|---|---|---|---|
| Daily Positions | `GET /api/v1/glonpt/{date}` | Date selected | GLONPT values are tropical |
| Daily Panchangam Transits | `GET /api/v1/daily-panchang/{date}` | Tab open | Exposes calculated transit summaries |
| Ephemeris Cross-Check | `GET /api/v1/ephemeris/{date}` | Technical Trace open | POS.OUT truncated JD |

Webhook triggers:

| Trigger | Webhook Event |
|---|---|
| Ingress history unavailable | `transits.history_insufficient` |
| Raw key rendered in UI | `localization.domain_key_missing` |

Calculations:

| Calculation | Formula / Rule |
|---|---|
| Rasi index | `floor(nirayana_longitude / 30) + 1` |
| Nakshatra index | `floor(nirayana_longitude / (360 / 27)) + 1` |
| Pada index | `floor((longitude_within_nakshatra) / (360 / 108)) + 1` |
| Ketu longitude | `(rahu_longitude + 180) mod 360` |
| Longitude normalization | `normalized = ((value % 360) + 360) % 360` |

Data flow:

```text
User opens Planetary Transits
  -> Frontend requests GLONPT and daily Panchangam transit summaries
  -> Backend converts tropical GLONPT using daily ayanamsha where required
  -> Rahu is read as nirayana and handled without subtracting ayanamsha
  -> Frontend renders positions, rasi, nakshatra, and warnings
```

User stories:

1. As a domain reviewer, I want tropical and nirayana bases clearly marked so that I can detect incorrect ayanamsha handling.
2. As a user, I want planetary rasi positions for a date so that I can interpret the daily calendar context.

#### 4.2.5 T5 Pata Events

| Sub-Tab | Description |
|---|---|
| Event List | Lists computed pata events and classifications |
| Event Detail | Shows sparsha, madhya, moksha, source, interpolation, and classification |
| Series Review | Shows raw declination series around the event |
| Source Comparison | Compares `pos_pdf`, `ours_xlsx`, and Horizons sources where available |
| Verification | Allows authorized reviewers to approve, reject, or comment |

API mapping:

| Sub-Tab | API Call | Trigger |
|---|---|---|
| Event List | `GET /api/v1/patas?source={source}&interp={mode}&dt={step}` | Tab open, filter change |
| Event Detail | `GET /api/v1/patas?source={source}` | Event selection |
| Series Review | `GET /api/v1/patas/series?source={source}` | Series sub-tab open |
| Verification Status | `GET /api/v1/patas/verify` | Verification sub-tab open |
| Verification Update | `PUT /api/v1/patas/verify/{index}` | Reviewer submits decision |

Webhook triggers:

| Trigger | Webhook Event | Purpose |
|---|---|---|
| Pata verification submitted | `review.pata_verification_changed` | Audit and reviewer notification |
| Source comparison exceeds tolerance | `review.pata_source_deviation` | Escalate calculation review |

Calculations:

| Calculation | Formula / Rule |
|---|---|
| Pata gap | `gap = abs(sun_declination) - abs(moon_declination)` |
| Contact window | Event active while `abs(gap) <= 32 arcminutes` |
| Sparsha | Contact window opening |
| Madhya | Zero crossing of `gap` inside the contact window |
| Moksha | Contact window closing |
| Vyatipata | Same gola and different ayana at madhya |
| Vaidhriti | Different gola and same ayana at madhya |
| Patabhava | Sun sign or ayana changes within the event window |
| Samanya | Moon sign or ayana changes within the event window |

Data flow:

```text
Reviewer selects source and interpolation settings
  -> Frontend requests pata events
  -> Backend reads/caches required source files and builds declination curves
  -> Backend detects contact windows and classifies events
  -> Frontend displays event list and source metadata
  -> Reviewer opens series review
  -> Frontend requests raw series around event
  -> Reviewer submits verification decision
  -> Backend stores verification status and audit metadata
  -> Webhook notifies review/audit subscribers
```

User stories:

1. As a reviewer, I want to compare pata events across declination sources so that I can identify calculation or source discrepancies.
2. As an administrator, I want every verification action audited so that publication approvals are accountable.

#### 4.2.6 T6 Lagna

| Sub-Tab | Description |
|---|---|
| Daily Lagna Periods | Lists ascendant periods for selected date |
| Timeline | Visual timeline of lagna windows |
| Technical Basis | Shows clock basis, location context, and calculation warnings |

API mapping:

| Sub-Tab | API Call | Trigger | Notes |
|---|---|---|---|
| Daily Lagna Periods | `GET /api/v1/lagna?date_str={date}` | Tab open, date change | Date is a query parameter |
| Daily Panchangam Context | `GET /api/v1/daily-panchang/{date}` | Tab open | Provides sunrise/day context |

Webhook triggers:

| Trigger | Webhook Event |
|---|---|
| Lagna route returns 404 | `lagna.date_unavailable` |
| UTC/IST display conflict detected | `lagna.clock_warning` |

Calculations:

| Calculation | Description |
|---|---|
| Display conversion | Lagna periods returned in UTC must be converted or clearly labeled for user display |
| Timeline positioning | `left_percent = minutes_from_timeline_start / total_timeline_minutes * 100` |
| Duration | `duration_minutes = end_time - start_time` |

Data flow:

```text
User opens Lagna tab
  -> Frontend requests lagna periods using date_str query parameter
  -> Backend returns UTC lagna windows
  -> Frontend applies configured display timezone or labels UTC explicitly
  -> UI renders list and timeline with date-boundary warnings
```

User stories:

1. As a user, I want lagna periods shown in a clear timeline so that I can understand ascendant windows during the day.
2. As a technical reviewer, I want clock basis warnings so that UTC and IST values are not accidentally compared.

#### 4.2.7 T7 Source Data

| Sub-Tab | Description |
|---|---|
| API Health | Shows backend health and route availability |
| Data Coverage | Shows supported date ranges by route/source |
| Source Files | Shows source file descriptions and conventions |
| Diagnostics | Shows recent API errors and response metadata |

API mapping:

| Sub-Tab | API Call | Trigger |
|---|---|---|
| API Health | `GET /health` | Tab open, manual refresh |
| Ephemeris Diagnostics | `GET /api/v1/ephemeris/{date}` | Date selected |
| TNY Diagnostics | `GET /api/v1/tny/{date}` | Date selected |
| GLONPT Diagnostics | `GET /api/v1/glonpt/{date}` | Date selected |
| Sidereal Diagnostics | `GET /api/v1/sidereal/{date}` | Date selected |

Webhook triggers:

| Trigger | Webhook Event |
|---|---|
| Health check fails | `ops.backend_unhealthy` |
| Data convention warning acknowledged | `review.source_warning_acknowledged` |

Data flow:

```text
User opens Source Data tab
  -> Frontend checks backend health
  -> Frontend requests selected diagnostic routes
  -> Frontend maps each route to source-file provenance and date convention
  -> UI displays data status, warnings, and unavailable-source messages
```

User stories:

1. As a support engineer, I want route-level diagnostics so that I can distinguish backend downtime from missing source data.
2. As a data engineer, I want visible source conventions so that reviewers do not conflate truncated and full Julian Dates.

#### 4.2.8 T8 Print & Export

| Sub-Tab | Description |
|---|---|
| Daily Print | Print-ready single-day layout |
| Monthly Print | Print-ready month layout |
| Event Export | CSV/JSON export for pata, transits, or lagna tables |
| Preview Settings | Locale, page size, density, and selected fields |

API mapping:

| Sub-Tab | API Call | Trigger |
|---|---|---|
| Daily Print | `GET /api/v1/daily-panchang/{date}` | Preview open |
| Monthly Print | `GET /api/v1/daily-panchang/{date}` for range | Month preview open |
| Pata Export | `GET /api/v1/patas?source={source}` | Export requested |
| Lagna Export | `GET /api/v1/lagna?date_str={date}` | Export requested |

Webhook triggers:

| Trigger | Webhook Event |
|---|---|
| Print preview opened | `export.preview_opened` |
| Export completed | `export.completed` |
| Export failed | `export.failed` |

Calculations:

| Calculation | Description |
|---|---|
| Print completeness | `available_required_fields / total_required_fields` |
| Page fit validation | Detect overflow in required print containers before enabling final export |
| Month range | Visible calendar days clipped to supported date range |

Data flow:

```text
User selects print/export type
  -> Frontend gathers required date range and fields
  -> Frontend requests required APIs
  -> Data normalized into print model
  -> Locale labels and domain values resolved
  -> Preview rendered with print CSS
  -> User prints or exports
  -> Export webhook records completion
```

User stories:

1. As a publisher, I want print-ready day and month layouts so that I can produce publication drafts.
2. As a reviewer, I want exported event tables so that I can compare data offline.

#### 4.2.9 T9 Administration

| Sub-Tab | Description |
|---|---|
| Review Queue | Shows items requiring internal review |
| Audit Log | Shows administrative and verification actions |
| Localization QA | Shows missing keys or fallback usage |
| Operations | Shows API health, deployment metadata, and incident links |

API mapping:

| Sub-Tab | API Call | Trigger |
|---|---|---|
| Review Queue | `GET /api/v1/patas/verify` | Tab open |
| Update Verification | `PUT /api/v1/patas/verify/{index}` | Admin action |
| Health | `GET /health` | Operations open |

Webhook triggers:

| Trigger | Webhook Event |
|---|---|
| Admin login | `admin.session_started` |
| Verification changed | `admin.verification_changed` |
| Missing localization key found | `admin.localization_gap_detected` |
| Operational incident acknowledged | `admin.incident_acknowledged` |

User stories:

1. As an administrator, I want a review queue so that publication-blocking items can be resolved before release.
2. As a compliance reviewer, I want audit logs so that sensitive changes are attributable.

### 4.3 Cross-Tab Requirements

| Requirement ID | Requirement |
|---|---|
| FR-X1 | The selected date shall be shared across all date-aware tabs. |
| FR-X2 | The selected locale shall apply globally without requiring page reload. |
| FR-X3 | The application shall preserve tab and sub-tab state in the URL where practical. |
| FR-X4 | All unsupported dates shall display a user-facing range message. |
| FR-X5 | Loading, empty, partial, and error states shall be visually distinct. |
| FR-X6 | All domain values returned by the backend shall be reconciled through translation/domain-name mapping before display. |
| FR-X7 | All numeric astronomical values shall show units where applicable. |
| FR-X8 | The UI shall distinguish IST, UTC, TT, and source-specific time bases where relevant. |

### 4.4 Calculation Definitions and Panchangam Rules

This section defines the business-visible calculation rules that the application must document, display, or validate. The frontend shall not invent astronomical values. Calculation output shall come from backend APIs, seeded database records, parsed source files, or documented formulas applied to those inputs.

#### 4.4.1 Calculation Ownership

| Calculation Area | System of Record | Frontend Responsibility |
|---|---|---|
| Tithi, nakshatra, and yoga end-times | Pre-tabulated TNY records served by backend APIs | Display values, handle next-day notation, and show source trace |
| Karana boundaries | Backend calculation modules | Display current karana and end-time |
| Sunrise, sunset, and dina pramanam | Backend sunrise/sunset calculation | Display IST values and derived day length |
| Rahu Kalam, Yamaganda, Gulika | Backend or shared period calculation based on sunrise-to-sunset division | Display intervals and labels |
| Durmuhurtham | Backend or shared muhurtam calculation based on weekday and daytime/nighttime divisions | Display intervals and warnings |
| Varjyam and Amrita | Backend calculation using nakshatra duration and offset tables | Display intervals touching selected day |
| Planetary transits | Backend calculation using GLONPT, 97AYSM, RAHU.txt, and derived values | Display rasi, nakshatra, pada, ingress, and source convention |
| Pata events | Backend pata engine | Display event windows, classification, source, and verification status |
| Lagna periods | Backend lagna engine | Display timeline and clock-basis labeling |

#### 4.4.2 Time, Day Boundary, and Unit Rules

| Rule | Definition |
|---|---|
| Civil display timezone | Public daily Panchangam times shall be displayed in IST unless explicitly labeled otherwise. |
| Savana day | The Panchangam day runs from local sunrise to the next local sunrise, not midnight to midnight. |
| Next-day rendering | If an anga end-time is earlier than sunrise, the display time shall be treated as belonging to the next civil day. |
| Ghatika | `1 ghatika = 24 minutes = 0.4 hours`. |
| Vighatika | `1 vighatika = 24 seconds`; `60 vighatika = 1 ghatika`. |
| Day duration | `dina_pramanam = sunset_time - sunrise_time`. |
| Night duration | `ratri_pramanam = next_day_sunrise_time - sunset_time`. |
| Segment division | For daytime periods, divide `dina_pramanam` into eight equal parts unless a specific rule defines another divisor. |

Time rendering requirements:

1. Times at or beyond 24:00 shall display with a next-day marker.
2. UTC, TT, and IST values shall not be compared in the UI without conversion or explicit labeling.
3. Technical tabs shall show the source time basis when values are derived from POS.OUT, Moon declination PDF, Horizons, or other source streams.

#### 4.4.3 Sunrise, Sunset, and Day Length

The backend shall calculate sunrise and sunset using spherical solar geometry. The frontend shall display the returned values and shall not recalculate them independently for authoritative output.

| Item | Formula / Rule |
|---|---|
| Zenith | `90.8333 degrees`, including refraction and solar semi-diameter. |
| Solar declination | Read or derived from approved ephemeris inputs. |
| Hour angle | `cos(H) = (cos(zenith) - sin(latitude) * sin(declination)) / (cos(latitude) * cos(declination))`. |
| Local hour angle | `H_hours = degrees(H) / 15`. |
| Longitude adjustment | Adjust from reference meridian using `(observer_longitude - reference_longitude) / 15`. |
| Sunrise | `local_solar_noon - H_hours`, adjusted for longitude and equation/source conventions. |
| Sunset | `local_solar_noon + H_hours`, adjusted for longitude and equation/source conventions. |
| Dina pramanam | `sunset - sunrise`. |

Data flow:

```text
Date and observer location
  -> Backend obtains solar position and source conventions
  -> Backend applies spherical hour-angle sunrise formula
  -> Backend returns sunrise, sunset, and day duration in IST
  -> Frontend renders timings and uses them for display alignment
```

Acceptance note: If the backend returns sunrise/sunset as unavailable for a date or location, the frontend shall show a partial-data warning and shall not estimate the values.

#### 4.4.4 Tithi, Nakshatra, Yoga, and Karana

Tithi, nakshatra, and yoga end-times are served from pre-tabulated TNY source data. They are not recomputed by the frontend.

| Item | Business Definition | Calculation / Source Rule |
|---|---|---|
| Tithi | Lunar day based on Sun-Moon angular separation | Display backend/TNY value; do not recompute in frontend |
| Nakshatra | Lunar mansion occupied by the Moon | Display backend/TNY value; do not recompute end-time in frontend |
| Yoga | Sum-based Panchangam limb | Display backend/TNY value; do not recompute end-time in frontend |
| Karana | Half-tithi division | Display backend-calculated karana boundary |

Reference formulas for technical trace only:

| Item | Formula |
|---|---|
| Tithi index | `floor(((moon_longitude - sun_longitude) mod 360) / 12) + 1` |
| Nakshatra index | `floor(moon_nirayana_longitude / (360 / 27)) + 1` |
| Yoga index | `floor(((moon_nirayana_longitude + sun_nirayana_longitude) mod 360) / (360 / 27)) + 1` |
| Karana boundary | One karana covers `6 degrees` of Sun-Moon elongation |

Display rules:

1. End-times shall be measured against the savana day.
2. If a TNY hour value is greater than 24, the frontend shall preserve next-day meaning.
3. If an end-time precedes sunrise, it shall be rendered as a next-day continuation rather than as a previous midnight value.

#### 4.4.5 Rahu Kalam, Yamaganda, and Gulika

Rahu Kalam, Yamaganda, and Gulika are daytime periods derived by dividing the interval from sunrise to sunset into eight equal segments. The selected segment depends on the weekday.

Formula:

```text
day_duration_minutes = sunset_minutes - sunrise_minutes
segment_duration = day_duration_minutes / 8
segment_start(n) = sunrise_minutes + (n - 1) * segment_duration
segment_end(n) = sunrise_minutes + n * segment_duration
```

Segment mapping:

| Weekday | Rahu Kalam Segment | Yamaganda Segment | Gulika Segment |
|---|---:|---:|---:|
| Sunday | 8 | 5 | 7 |
| Monday | 2 | 4 | 6 |
| Tuesday | 7 | 3 | 5 |
| Wednesday | 5 | 2 | 4 |
| Thursday | 6 | 1 | 3 |
| Friday | 4 | 7 | 2 |
| Saturday | 3 | 6 | 1 |

Data flow:

```text
Sunrise and sunset
  -> Divide daylight into eight equal segments
  -> Select weekday-specific segment for Rahu Kalam, Yamaganda, and Gulika
  -> Format segment start/end in IST
  -> Display in Daily Panchangam, Dashboard, Calendar, and Print tabs
```

Validation requirements:

1. Periods must always fall between sunrise and sunset.
2. Segment durations must be equal for a given date after rounding tolerance.
3. Rounding shall not create overlapping or reversed intervals.

#### 4.4.6 Durmuhurtham

Durmuhurtham periods are inauspicious muhurtam windows derived from weekday-specific muhurtam positions. The calculation depends on sunrise, sunset, weekday, and the division of day or night into 15 muhurtams.

Base formulas:

```text
day_muhurtham_duration = (sunset - sunrise) / 15
night_muhurtham_duration = (next_day_sunrise - sunset) / 15
day_muhurtham_start(n) = sunrise + (n - 1) * day_muhurtham_duration
day_muhurtham_end(n) = sunrise + n * day_muhurtham_duration
night_muhurtham_start(n) = sunset + (n - 1) * night_muhurtham_duration
night_muhurtham_end(n) = sunset + n * night_muhurtham_duration
```

Weekday mapping:

| Weekday | Durmuhurtham Windows |
|---|---|
| Sunday | Day muhurtam 4 |
| Monday | Day muhurtam 9 and day muhurtam 12 |
| Tuesday | Day muhurtam 4 and night muhurtam 7 |
| Wednesday | Day muhurtam 8 |
| Thursday | Day muhurtam 6 and day muhurtam 12 |
| Friday | Day muhurtam 4 and day muhurtam 9 |
| Saturday | Day muhurtam 1 and day muhurtam 2 |

Display requirements:

1. More than one Durmuhurtham window may exist on a date.
2. Night Durmuhurtham windows may cross midnight and must carry a next-day marker where required.
3. If next-day sunrise is unavailable, night Durmuhurtham shall show as unavailable rather than estimated.
4. Print views shall show Durmuhurtham separately from Rahu Kalam, Yamaganda, and Gulika.

#### 4.4.7 Abhijit Muhurtham

Abhijit Muhurtham is a midday auspicious interval derived from the daytime duration. It may be suppressed or flagged on weekdays or dates where the domain rules require exclusion.

Formula:

```text
local_midday = sunrise + (sunset - sunrise) / 2
abhijit_duration = (sunset - sunrise) / 15
abhijit_start = local_midday - abhijit_duration / 2
abhijit_end = local_midday + abhijit_duration / 2
```

Display requirements:

1. If enabled by business rules, Abhijit Muhurtham shall appear in auspicious periods.
2. If suppressed by domain rule, the UI shall show either no interval or an explicit "not applicable" status depending on product decision.
3. The calculation shall use the selected date's sunrise and sunset, not fixed clock times.

#### 4.4.8 Varjyam and Amrita

Varjyam and Amrita intervals are computed from nakshatra-specific offset tables. Offsets are measured from the nakshatra start, not from sunrise.

Formulas:

```text
duration_ghati_equivalent = nakshatra_duration_hours * 2.5
ratio = duration_ghati_equivalent / 60
offset_hours = table_offset_ghati * ratio * 0.4
varjyam_duration_hours = 4.0 * 0.4
amrita_duration_hours = 3.75 * 0.4
interval_start = nakshatra_start + offset_hours
interval_end = interval_start + duration_hours
```

Requirements:

1. Every nakshatra touching the selected savana day shall be evaluated.
2. Varjyam and Amrita shall use independent offset tables.
3. Intervals overlapping the selected day shall be clipped or displayed with clear previous-day/next-day notation.
4. Missing nakshatra start or end data shall produce a partial-data warning.

#### 4.4.9 Planetary Transits

Planetary transits shall be computed and displayed using correct source coordinate conventions. The UI must identify whether a source is tropical or nirayana.

Source rules:

| Source | Coordinate Basis | Rule |
|---|---|---|
| GLONPT | Tropical | Convert to nirayana using daily ayanamsha before rasi/nakshatra display |
| 97AYSM coord_1 | Ayanamsha | Use as daily ayanamsha input |
| 97AYSM coord_2 | Moon nirayana longitude | Do not subtract ayanamsha |
| 97AYSM coord_3 | Sun nirayana longitude | Do not subtract ayanamsha |
| RAHU.txt | Rahu nirayana longitude | Do not subtract ayanamsha |
| Ketu | Derived | `(rahu + 180) mod 360` |

Formulas:

| Item | Formula |
|---|---|
| Nirayana longitude from tropical | `(tropical_longitude - ayanamsha) mod 360` |
| Rasi index | `floor(nirayana_longitude / 30) + 1` |
| Longitude inside rasi | `nirayana_longitude mod 30` |
| Nakshatra index | `floor(nirayana_longitude / (360 / 27)) + 1` |
| Pada index | `floor((nirayana_longitude mod (360 / 27)) / (360 / 108)) + 1` |
| Ketu longitude | `(rahu_longitude + 180) mod 360` |
| Normalization | `((longitude % 360) + 360) % 360` |

Ingress detection:

```text
For each body and date range:
  -> Build ordered longitude series
  -> Normalize longitude across 0/360 boundary
  -> Detect crossing of rasi, nakshatra, or pada boundary
  -> Interpolate crossing time between bracketing records
  -> Return ingress event with body, boundary, timestamp, and source basis
```

Requirements:

1. Ingress events require sufficient prior history; missing history shall be shown as a warning.
2. No body shall be inferred from a missing planet number.
3. Rahu and Ketu shall be handled as synthetic bodies separate from GLONPT planet numbers.

#### 4.4.10 Pata Events

Pata detection is based on kranti-samya: equality in the magnitudes of Sun and Moon declinations.

Formulas and definitions:

| Item | Rule |
|---|---|
| Gap | `gap = abs(sun_declination) - abs(moon_declination)` |
| Contact window | Event is active while `abs(gap) <= 32 arcminutes` |
| Sparsha | Time when the contact window opens |
| Madhya | Zero crossing of `gap` within the contact window |
| Moksha | Time when the contact window closes |
| Gola | Hemisphere indicated by sign of declination |
| Ayana | Rising declination is Uttarayana; falling declination is Dakshinayana |
| Vyatipata | Same gola and different ayana at madhya |
| Vaidhriti | Different gola and same ayana at madhya |
| Patabhava | Sun sign or ayana changes within the event window |
| Samanya | Moon sign or ayana changes within the event window |

Source time-basis requirements:

| Source | Time Basis | Delta-T Rule |
|---|---|---|
| `pos_pdf` | Sun 00:00 UT, Moon 00:00 TT | Evaluate Moon curve at `UT + delta_T` |
| `ours_xlsx` | Both 00:00 TT | Shift whole timeline back by delta_T |
| `horizons_xlsx` | Both 00:00 UT | No delta-T shift |
| `horizons_30min` | Both 00:00 UT | No delta-T shift |
| `horizons_1min` | Both 00:00 UT | No delta-T shift |

Data flow:

```text
Selected source and interpolation options
  -> Load Sun and Moon declination series
  -> Apply source-specific time-basis handling
  -> Compute gap series
  -> Detect contact windows
  -> Interpolate sparsha, madhya, moksha
  -> Classify event using gola and ayana at madhya
  -> Drop non-pata classifications unless review mode requests diagnostics
```

Requirements:

1. One contact window shall produce one event even if the gap crosses zero more than once.
2. Invalid source values shall be handled according to backend contract and surfaced in technical trace.
3. Review UI shall show source, interpolation mode, and bimba/topocentric settings when applicable.

#### 4.4.11 Lagna Periods

Lagna periods shall be computed by the backend lagna engine and displayed with clear clock basis.

Rules:

1. The lagna API accepts `date_str` as a query parameter.
2. Returned lagna windows may use UTC and may cross the selected civil-date boundary.
3. The frontend shall either convert to the selected display timezone or label UTC values explicitly.
4. Timeline rendering shall preserve chronological order even when a period starts on the previous or next civil date.

Timeline formulas:

```text
duration_minutes = end_time - start_time
left_percent = minutes_from_timeline_start / total_timeline_minutes * 100
width_percent = duration_minutes / total_timeline_minutes * 100
```

#### 4.4.12 Calculation Validation Requirements

| Validation ID | Requirement |
|---|---|
| CAL-V1 | No calculation shall silently extrapolate beyond available source-data coverage. |
| CAL-V2 | The frontend shall never subtract ayanamsha from values already identified as nirayana. |
| CAL-V3 | The frontend shall not recompute TNY tithi, nakshatra, or yoga end-times. |
| CAL-V4 | All rounded intervals shall preserve `start < end`. |
| CAL-V5 | All intervals shall indicate timezone or day-boundary status where ambiguity exists. |
| CAL-V6 | Calendar, print, and dashboard views shall use the same normalized calculation output model. |
| CAL-V7 | Technical trace views shall identify source route, source file family, coordinate basis, and time basis where available. |

### 4.5 Target Platform Architecture Flow

The pilot release shall use the existing Panchangam backend as the primary system of record. The broader platform vision may introduce additional services over time. This section maps the intended tab areas to services so business, design, and engineering teams can see where each capability belongs.

#### 4.5.1 Inline Tab-to-Service Flow

```text
Web Application Shell
  -> Daily Almanac / Dashboard
     -> Panchangam Service
        -> Daily Panchangam API
        -> Sun Times API
        -> Moon Data API
        -> TNY API
     -> Future Astronomy Service
        -> Moon phase
        -> Planet visibility
        -> Twilight windows
        -> Sky object highlights
     -> Future Weather / Sky Conditions Integration
        -> Cloud cover
        -> Transparency
        -> Light pollution

  -> Calendar / Festival Almanac
     -> Panchangam Service
        -> Daily Panchangam API
        -> Sun Times API
        -> Pata API
     -> Future Festival Rules Engine
        -> Regional observance rules
        -> Vrat rules
        -> Amanta / Purnimanta variants
        -> Calendar-system conversion

  -> Planetary Transits / Ephemeris Tools
     -> Panchangam Service
        -> GLONPT API
        -> Ephemeris API
        -> Daily Panchangam transit summaries
     -> Future Shared Astronomical Computation Service
        -> Apparent coordinates
        -> Rise / set / transit
        -> Sidereal time
        -> Twilight
        -> Conjunctions and occultations
     -> Future External Ephemeris Integrations
        -> JPL Horizons
        -> Swiss Ephemeris
        -> Approved reference datasets

  -> Pata Events
     -> Panchangam Service
        -> Pata API
        -> Pata Series API
        -> Pata Verification API
     -> Pata Engine
        -> POS.OUT
        -> Moon declination PDF
        -> Horizons source files
     -> Audit / Webhook Service
        -> Reviewer decision events
        -> Tamper-evident review history

  -> Lagna
     -> Panchangam Service
        -> Lagna API
        -> Daily Panchangam API
     -> Lagna Engine
        -> Ascendant period calculation
        -> Timeline output

  -> Jathakam / Horoscope Studio
     -> Future Astrology Calculation Service
        -> Birth chart generation
        -> Bhava cusps
        -> Divisional charts
        -> Dasha calculations
        -> Ashtakavarga
        -> Kundali matching
     -> Profile Service
        -> Birth details
        -> Saved charts
        -> Household profiles

  -> Muhurtham & Ceremony Planner
     -> Future Panchangam and Muhurtham Rules Engine
        -> Ceremony-specific filters
        -> Tarabalam
        -> Chandrabalam
        -> Panchanga Shuddhi
        -> Lagna Shuddhi
        -> Dosha exceptions
     -> Notification Service
        -> Saved ceremony reminders
        -> Calendar integrations

  -> Calculation Explainer Drawer
     -> Panchangam Service
        -> Source route and source-file trace
     -> Future Provenance Service
        -> Formula derivation
        -> Intermediate values
        -> Time scale and reference frame
        -> Algorithm version
        -> Cross-validation differences

  -> Learning Academy / Knowledge Base
     -> Content Service
        -> Articles
        -> Lessons
        -> Glossary
        -> Classical references
     -> Search Service
        -> Topic search
        -> Cross-reference lookup
     -> Progress Service
        -> Completed lessons
        -> Quizzes
        -> Saved experiments

  -> Author & Publishing Desk / Print & Export
     -> Export and Document Rendering Service
        -> PDF
        -> Print layouts
        -> PNG / social cards
        -> Monthly and yearly calendars
     -> Content Workflow Service
        -> Drafts
        -> Revisions
        -> Review approvals
        -> Publishing archive

  -> Source Data / Admin / Data Quality Desk
     -> Panchangam Service
        -> Health API
        -> Source diagnostics
        -> Verification API
     -> Data Import Pipeline
        -> Parser execution
        -> Normalization
        -> Validation
        -> Database seeding
     -> Observability Service
        -> Logs
        -> Metrics
        -> Traces
        -> Dependency health
     -> Security and Access Control
        -> Roles
        -> Secrets
        -> Feature flags

  -> Personalization / Notifications
     -> Identity and Profile Service
        -> Account settings
        -> Language
        -> Location
        -> Preferences
     -> Notification Service
        -> Email
        -> Push
        -> Calendar feed
        -> Digest generation
     -> Data Portability Service
        -> Account export
        -> Deletion
        -> Retention enforcement

  -> Public API / Embeds / Integrations
     -> API Gateway
        -> REST endpoints
        -> Future GraphQL endpoints
        -> Quotas
        -> Rate limits
     -> Developer Portal
        -> API keys
        -> Sandbox
        -> Documentation
     -> Widget Service
        -> Embeddable day card
        -> Panchangam strip
        -> Moon phase widget
```

#### 4.5.2 Core Service Inventory

| Service | Purpose | Pilot Status |
|---|---|---|
| Panchangam Service | Daily Panchangam, source-backed ephemeris routes, pata, lagna, sun times | Existing core backend |
| PostgreSQL Astro Database | Seeded source records for service APIs | Existing dependency |
| Source File Plane | Direct reads from `Docs/Data` for selected calculations | Existing dependency |
| Frontend Web Client | Multi-tab user interface and localization | Existing target client |
| Auth and RBAC Service | Authentication, roles, and restricted admin flows | Required for production admin |
| Audit and Webhook Service | Review history, export events, signed notifications | Required for production admin |
| Export and Rendering Service | PDF, print, image, and publication outputs | Future or extended pilot |
| Festival Rules Engine | Rule-based observance and regional calendar variants | Future |
| Astronomy Service | Moon phase, planet visibility, twilight, sky-object tools | Future |
| Astrology Calculation Service | Jathakam, charts, dashas, matching, Western astrology | Future |
| Muhurtham Rules Engine | Ceremony search, suitability scoring, exceptions | Future |
| Content and Learning Service | Articles, lessons, glossary, reference library | Future |
| Search and Indexing Service | Search across content, festivals, objects, and references | Future |
| Notification Service | Push, email, reminders, digests, calendar feeds | Future |
| Profile and Personalization Service | User preferences, saved locations, birth details, household profiles | Future |
| Developer Platform | Public APIs, widgets, integrations, quotas | Future |

### 4.6 Extended Platform Capability Backlog

The following capabilities were identified as part of the broader almanac platform vision. They shall be treated as roadmap candidates unless separately approved for the pilot release. Each item requires its own detailed requirements, calculation specification, data-source approval, and acceptance criteria before implementation.

#### 4.6.1 Daily Almanac Dual-Lens Dashboard

| Capability | Description | Pilot Relationship |
|---|---|---|
| Astronomy View | Tonight's sky, moon phase, celestial timetable, sky conditions, observation planner | Future; partially overlaps with daily dashboard |
| Astrology / Panchangam View | Cosmic weather, five limbs, auspicious timings, daily transits, festival highlights | Partially in pilot |
| Time Range Views | Week view, year view, personalized highlights, share-card export | Week/month partially in pilot; year/share future |

#### 4.6.2 Ephemeris and Time Tools

| Capability | Description | Pilot Relationship |
|---|---|---|
| Twilight and Sun Dynamics | Civil, nautical, astronomical twilight; solar noon; day length | Future enhancement |
| Planet Visibility Radar | Rise, set, transit, visibility, naked-eye indicators | Future |
| Planetarium | 2D/3D constellation and sky map | Future |
| Eclipse and Meteor Center | Local contact times, shower peaks, path maps | Future |
| Astronomical Clocks | Sidereal time, Julian Day, Delta-T, UTC/TT/UT1 display | Partially supported through diagnostics |
| Geometry Calculator | Equatorial, ecliptic, and horizontal coordinate tools | Future |
| Event Search | Date range, object, and event filters | Future |
| External Ephemeris Comparison | JPL Horizons, Swiss Ephemeris, approved datasets | Future, but useful for review |
| Space Weather, NEO, Aurora, Satellite Passes | Modern astronomy integrations | Future; requires external APIs |

#### 4.6.3 Jathakam and Muhurtham Studio

| Capability | Description | Pilot Relationship |
|---|---|---|
| Chart Generator | Vedic charts, South/North Indian style, Western wheel | Future |
| Planetary Positions and Bhava Cusps | Rasi, nakshatra, retrogression, combustion, houses | Future |
| Divisional Charts | D1, D9, D10, up to D60 | Future |
| Dasha Engine | Vimshottari and sub-periods | Future |
| Strengths and Dignities | Shadbala, avasthas, Pushkara Navamsa | Future |
| Ashtakavarga | BAV, SAV, sodhana calculations | Future |
| KP Engine | Cusps, star/sub lords, horary | Future |
| Ceremony Muhurtham Search | Marriage, housewarming, upanayanam, education, naming, purchases, business opening | Future |
| Kundali Matching | Ashtakoota, Kuja Dosha, Vedha, Rajju, Dasha Sandhi | Future |
| Reports | Horoscope and Muhurtham PDF exports | Future |

#### 4.6.4 Calculation Explainer Drawer

| Capability | Description | Pilot Relationship |
|---|---|---|
| Step-by-step derivation | Formulas, intermediate values, units | Future enhancement; source trace is pilot |
| Coordinate provenance | Source, frame, ayanamsha, and conversion details | Partially in pilot |
| Time-scale inspector | UTC, TT, UT1, JD, source timestamp basis | Partially in pilot |
| Algorithm inspector | Model version, parameters, and configuration | Future |
| Cross-validation | Reference comparison and numerical differences | Future |
| Classical references | Verified sastra references by edition/chapter/verse | Future |
| Reproducibility bundle | Inputs, observer coordinates, method provenance | Future |

#### 4.6.5 Learning Academy and Knowledge Base

| Capability | Description | Pilot Relationship |
|---|---|---|
| Astronomy Learning Track | Cosmology, optics, observing, astrophotography | Future |
| Astrology Learning Track | Foundations, transits, dasha, mundane and medical astrology | Future |
| Panchangam Track | Five limbs, calendar systems, astronomical basis | Future |
| Muhurtham Track | Selection rules, ceremony criteria, exceptions | Future |
| Interactive Sandboxes | Date/location/ayanamsha experiments | Future |
| Formula Library | Derivations, worked examples, citations | Future |
| Quizzes and Progress | Guided tutorials and learning state | Future |
| Glossary and Search | Terminology, transliteration, cross-references | Future; glossary exists in BRD |

#### 4.6.6 Author and Publishing Desk

| Capability | Description | Pilot Relationship |
|---|---|---|
| Social Card Studio | Instagram, WhatsApp, X, LinkedIn, Facebook graphics | Future |
| Reflection / Journal Editor | Editorial writing with embedded chart widgets | Future |
| Printable Panchangam | Monthly and yearly traditional calendars | Daily/monthly print partially in pilot |
| Magazine Builder | Multi-page astronomy or Panchangam digest | Future |
| Infographic Composer | Charts, diagrams, cards, and visualizations | Future |
| Editorial Workflow | Draft, review, approve, publish | Future |
| Asset Library | Templates, icons, illustrations, reusable layouts | Future |
| Quality Check | Pagination, fonts, Telugu glyphs, image resolution | Future enhancement to print QA |

#### 4.6.7 Panchangam and Festival Almanac

| Capability | Description | Pilot Relationship |
|---|---|---|
| Daily Panchangam | Five limbs and sunrise-to-sunrise Vedic day | In pilot |
| Monthly Panchangam | Tithi shading, Ekadashi, Amavasya, Purnima, Parva days | Partially in pilot |
| Festival Catalog | Rule-based festival determination | Future |
| Regional Calendar Systems | Amanta, Purnimanta, solar/lunar variants | Future |
| Traditional Year Calculators | Samvatsara, Shaka, Kali, other eras | Future |
| Pata Calendar | Vyatipata and Vaidhriti event timings | In pilot |
| Danyadhi Forecasts | Traditional rainfall, agriculture, commodity tables | Future |
| Eclipse Calendar | Eclipse sparsha, madhya, moksha, sutak | Future |
| Other Calendar Systems | Tamil, Malayalam, Bengali, Islamic, Hebrew, Chinese, interfaith | Future |
| Historical Archive | Historical almanac browser, time zones, reform history, correction log | Future |
| Observance Rules Engine | Authoring, regional overrides, sect preferences, custom observances | Future |

#### 4.6.8 Muhurtham and Ceremony Planner

| Capability | Description | Pilot Relationship |
|---|---|---|
| Muhurtham Home | Candidate dates, saved events, upcoming ceremonies | Future |
| Ceremony Wizards | Marriage, housewarming, upanayanam, education, naming, feeding, vehicle, property, business | Future |
| Candidate Calendar | Ranked dates and suitability indicators | Future |
| Instant Checker | Assess user-selected date and time | Future |
| Reminders | Saved muhurthams and calendar integration | Future |

#### 4.6.9 Vastu Shastra and Spatial Tools

| Capability | Description | Pilot Relationship |
|---|---|---|
| Vastu Knowledge Base | Traditional rules and explanations | Future |
| Direction Compass | Site orientation and bearings | Future |
| Pada Grids | 8 directions, 32 pada, 64/81-pada mandala | Future |
| Placement Advisor | Room, entrance, and zoning recommendations | Future |
| Aaya Calculator | Traditional dimensional classification | Future |
| Site Analyzer | Plot dimensions and orientation | Future |

#### 4.6.10 Personalization, Onboarding, and Notifications

| Capability | Description | Pilot Relationship |
|---|---|---|
| User Profile | Birth details, saved locations, preferences | Future |
| Global Location Manager | City, coordinates, elevation, timezone | Future enhancement |
| Preferences | Ayanamsha, house system, language, theme | Locale partially in pilot |
| Notifications | Festival, vrat, shraddha, custom reminders | Future |
| Calendar Integrations | ICS, Google, Outlook, Apple | Future |
| Household Profiles | Multiple members, charts, widgets | Future |
| Onboarding | Guided tours, tutorials, empty-state guidance | Future |
| Digest | Daily/weekly email and push summaries | Future |
| Data Portability | Export, deletion, retention, import, backup/restore | Future; required if accounts launch |

#### 4.6.11 Admin, Developer, and Data Quality Desk

| Capability | Description | Pilot Relationship |
|---|---|---|
| Ephemeris Desk | Source inspection for POS.OUT, GLONPT, 97AYSM, TNY, ST.OUT | Partially in pilot |
| Precision Sandbox | Internal calculation comparison against references | Future |
| External Almanac Comparison | Compare computed results against approved external references | Future |
| Editorial Queue | Review, approve, reject, flag events | Pata verification in pilot |
| Provenance Inspector | Inputs, algorithm versions, conventions | Partially in pilot |
| Import Pipeline UI | Parsing, normalization, validation, ingestion | Future |
| Scheduled Jobs | Batch calculations and calendar generation | Future |
| Audit Logging | Tamper-evident administrative history | Required for production admin |
| Localization Tracker | Missing keys and locale coverage | Future enhancement |
| Analytics and Feedback | Usage, retention, funnels, reports, feedback inbox | Future |
| Release Management | App, data, API versioning, changelog, deprecation policy | Future but recommended |

#### 4.6.12 Cross-System, Public API, and Ambient Channels

| Capability | Description | Pilot Relationship |
|---|---|---|
| Western Astrology Studio | Tropical charts, house systems, progressions, returns, synastry | Future |
| Cross-System Synthesis | Vedic/Western comparison, ayanamsha comparison, divergence explanations | Future |
| Public API | Developer keys, REST/GraphQL, quotas, sandbox | Future |
| Embeds and Widgets | Panchangam strip, day card, moon phase, countdown | Future |
| CMS and Automation Integrations | WordPress, Zapier, Make, IFTTT | Future |
| White-Label Licensing | Partner distribution | Future |
| Wearables | Apple Watch, Wear OS, widgets, live activities | Future |
| Voice and Ambient | Siri, Google Assistant, Alexa, smart displays, car modes | Future |

### 4.7 Scope Governance for Added Capabilities

Because the extended platform backlog contains many domains with distinct data, compliance, and calculation needs, each future capability shall pass the following gates before entering delivery scope:

| Gate | Requirement |
|---|---|
| Business approval | Product owner confirms the capability belongs in the current release or roadmap increment. |
| Source-data approval | Data engineer confirms authoritative source files, APIs, or formulas are available. |
| Calculation specification | Domain expert and engineering agree on formulas, exceptions, time basis, and validation cases. |
| Compliance review | Security and legal review personal data, payment, account, notification, and external API implications. |
| API contract | Backend or integration owner publishes request/response payloads and error states. |
| UX acceptance | Design provides usable wireframes for desktop and mobile states. |
| QA plan | QA defines test cases, reference dates, regression checks, and non-functional validation. |

---

## 5. Non-Functional Requirements

### 5.1 Performance Benchmarks

| Area | Requirement | Target |
|---|---|---|
| Initial application load | First usable screen on broadband | <= 3.0 seconds |
| Tab switch with cached data | Display previously loaded tab | <= 300 ms |
| Tab switch with API load | Display primary tab content | <= 2.0 seconds |
| Daily Panchangam API response | Backend processing under normal load | <= 800 ms p95 |
| Pata event load | Backend processing after cache warmup | <= 2.5 seconds p95 |
| Calendar month render | 30 to 42 visible days | <= 4.0 seconds p95 |
| Print preview render | Daily print view | <= 2.0 seconds p95 |
| Export generation | CSV/JSON for visible dataset | <= 5.0 seconds p95 |

### 5.2 Security Requirements

| Security Area | Requirement |
|---|---|
| Authentication | Public read tabs may be anonymous; Administration and Verification actions require authenticated users. |
| Authorization | Role-based access control shall restrict verification, audit, and operations tabs to authorized roles. |
| Encryption in transit | All production traffic shall use TLS 1.2 or higher. |
| Encryption at rest | Production database backups and any stored audit logs shall be encrypted at rest. |
| Audit logging | Administrative actions, verification updates, export actions, and failed privileged access attempts shall be logged. |
| Input validation | Dates, source names, interpolation modes, and export parameters shall be validated before API calls. |
| Secret management | API secrets, database credentials, and webhook signing secrets shall not be stored in frontend code. |
| Webhook security | Webhooks shall use signed payloads and replay protection. |
| CORS | Production shall use explicit allowed origins when credentials are enabled. |
| Data minimization | The system shall not collect unnecessary personal data for public lookup flows. |

### 5.3 Scalability Requirements

| Area | Requirement |
|---|---|
| Read traffic | The system shall scale horizontally for read-heavy public traffic. |
| Caching | Stable API responses for historical dates may be cached by date, source, and locale-neutral data key. |
| Pata computation | Pata source parsing should use backend caching to avoid repeated cold parsing during active review sessions. |
| Frontend batching | Calendar views shall limit concurrent API calls to avoid overloading the backend. |
| Database | Database connection pools shall be sized for sequential route behavior and expected concurrent users. |

### 5.4 Availability and Reliability

| Requirement | Target |
|---|---|
| Public read availability | 99.5% monthly uptime during pilot |
| Administration availability | 99.0% monthly uptime |
| Recovery time objective | <= 4 hours |
| Recovery point objective | <= 24 hours for audit and verification data |
| Graceful degradation | Source-data and diagnostic tabs may show partial state without blocking daily lookup where independent |
| Monitoring | Health checks, API latency, error rates, and webhook failures shall be monitored |

### 5.5 Compliance Standards

| Standard | Applicability | Requirement |
|---|---|---|
| GDPR | Applies if EU users or personal data are processed | Provide privacy notice, data minimization, lawful basis, deletion process for user account data |
| PCI DSS | Not directly applicable if no payment card data is processed | If payments are added later, use a PCI-compliant payment provider and avoid storing card data |
| OWASP ASVS / Top 10 | Applies to web application security | Validate authentication, authorization, injection protection, logging, and secure configuration |
| Accessibility | Applies to public web UI | Target WCAG 2.1 AA for navigation, color contrast, keyboard access, and screen-reader labels |
| Audit Governance | Applies to administrative changes | Maintain immutable or tamper-evident audit records for verification decisions |

### 5.6 Accessibility and Usability

| Requirement | Target |
|---|---|
| Keyboard navigation | All tabs, sub-tabs, date controls, and admin actions accessible by keyboard |
| Screen readers | Semantic headings, table captions, ARIA labels for tab state |
| Color contrast | WCAG AA contrast for text and controls |
| Responsive design | Usable on desktop, tablet, and mobile viewports |
| Print readability | Printable views avoid clipped text, overlapping fields, and ambiguous next-day time notation |

---

## 6. Risks & Assumptions

### 6.1 External and Internal Dependencies

| Dependency | Risk | Mitigation |
|---|---|---|
| PostgreSQL database | Most routes fail if database is unreachable | Health checks, connection monitoring, backup/restore runbooks |
| Parsed source files under `Docs/Data/` | Missing files can break source-dependent features | Deployment checks verifying required files exist |
| Pata source files | Cold parsing can be slow or fail on malformed data | Cache parsed series and expose source diagnostics |
| Backend API contracts | Frontend may break if response shape changes | Version APIs or contract-test critical payloads |
| Locale catalogues | Missing translations silently degrade user experience | Localization QA tab and release checks |
| Webhook consumers | Downstream systems may be unavailable | Retry with exponential backoff and dead-letter queue |
| Browser print engine | Print layouts differ by browser | Cross-browser print QA and print-specific CSS |

### 6.2 Potential Failures and Mitigation Strategies

| Failure Scenario | Impact | Mitigation |
|---|---|---|
| Date outside supported range | User may misinterpret blank data | Show explicit out-of-range message and disable unavailable dates |
| Incorrect time-basis comparison | Wrong display or review conclusion | Label IST, UTC, TT, and source basis in technical views |
| Ayanamsha applied to already-nirayana data | Major astronomical error | Add technical trace and regression tests for source conventions |
| Concurrent API bursts from calendar tab | Backend saturation | Request throttling, caching, and limited concurrency |
| Pata verification update fails | Review workflow blocked | Preserve local draft, retry, and show clear failure state |
| Missing localization key | Raw key displayed to users | Log event, show fallback, and include key in Localization QA |
| Webhook replay or spoofing | False audit or incident records | Signed webhooks, timestamp checks, replay nonce storage |
| Print overflow | Publication output unusable | Automated visual QA and manual print acceptance tests |

### 6.3 Assumptions

1. Users primarily search dates within the supported pilot data window.
2. Public users do not require login for read-only Panchangam lookup.
3. Administrative users can be provisioned through an enterprise identity provider or equivalent authenticated mechanism.
4. Backend APIs remain the source of truth for calculation and source-data interpretation.
5. The frontend does not recompute tithi, nakshatra, or yoga end-times.
6. Business stakeholders accept a clear unsupported-date message where source coverage does not exist.
7. Initial payment, subscription, and PCI-scoped features are not included.
8. Telugu, romanised Telugu, and English are sufficient for the pilot release.
9. The deployment environment supports HTTPS, environment variables, persistent PostgreSQL, logging, and monitoring.

---

## 7. Acceptance Criteria

### 7.1 Functional Validation Points

| ID | Acceptance Criterion |
|---|---|
| AC-F1 | A user can select a supported date and view daily Panchangam details without page reload. |
| AC-F2 | A user selecting an unsupported date sees a clear message and no fabricated values. |
| AC-F3 | Dashboard, Daily Panchangam, Calendar, Transits, Pata, Lagna, Source Data, Print & Export, and Administration tabs are present. |
| AC-F4 | Each tab exposes the sub-tabs defined in this BRD or an approved equivalent. |
| AC-F5 | Daily Panchangam values are loaded from backend APIs and not hardcoded in the frontend. |
| AC-F6 | Calendar month view renders date cells with loading, complete, partial, and unavailable states. |
| AC-F7 | Pata event list supports source selection and event detail inspection. |
| AC-F8 | Authorized reviewers can submit pata verification decisions. |
| AC-F9 | Unauthorized users cannot submit or view restricted administrative actions. |
| AC-F10 | Print preview renders daily and monthly views with selected locale labels. |
| AC-F11 | Locale switching updates static UI labels and domain display names. |
| AC-F12 | Source Data tab identifies source conventions, date coverage, and diagnostic route status. |

### 7.2 Non-Functional Validation Points

| ID | Acceptance Criterion |
|---|---|
| AC-N1 | Initial application load meets the <= 3.0 second target on the defined test profile. |
| AC-N2 | Cached tab switch completes within <= 300 ms. |
| AC-N3 | API-backed tab content renders within <= 2.0 seconds p95 under expected pilot load. |
| AC-N4 | Production traffic uses HTTPS. |
| AC-N5 | Administrative actions generate audit log records with actor, action, timestamp, and result. |
| AC-N6 | Webhook payloads are signed and replay-protected. |
| AC-N7 | Public pages meet WCAG 2.1 AA contrast and keyboard navigation requirements. |
| AC-N8 | The system exposes operational health and error-rate monitoring. |
| AC-N9 | CORS configuration uses explicit production origins when credentials are enabled. |

### 7.3 Business Validation Points

| ID | Acceptance Criterion |
|---|---|
| AC-B1 | Product owner approves the tab structure and release scope. |
| AC-B2 | Domain expert approves representative daily Panchangam displays for sampled dates. |
| AC-B3 | Data engineer approves source provenance and time-basis labeling. |
| AC-B4 | Calendar publisher approves daily and monthly print previews. |
| AC-B5 | Internal reviewer completes all required pata verification items before publication. |
| AC-B6 | Support team confirms unsupported-date and partial-data messages are understandable. |

---

## 8. Appendices

### 8.1 Glossary of Terms

| Term | Definition |
|---|---|
| Ayanamsha | Angular difference used to convert tropical longitude to sidereal longitude. |
| Drik-siddhanta | Observational/astronomical calculation tradition using actual celestial positions. |
| Ghatika | Traditional time unit equal to 24 minutes. |
| GLONPT | Source stream containing apparent geocentric longitude and ecliptic latitude. |
| IST | Indian Standard Time, UTC+05:30. |
| JD | Julian Date. Some source tables use full JD and others use truncated JD. |
| Karana | Half-tithi division used in Panchangam. |
| Lagna | Ascendant sign rising on the eastern horizon. |
| Nakshatra | One of 27 lunar mansions. |
| Nirayana | Sidereal coordinate frame. |
| Panchangam | Traditional almanac with five primary limbs and additional daily details. |
| Pata | Kranti-samya event based on equality of Sun and Moon declination magnitudes. |
| Rasi | Zodiac sign division of 30 degrees. |
| Sayana | Tropical coordinate frame. |
| Tithi | Lunar day based on angular separation of Moon and Sun. |
| TNY | Pre-tabulated source data for tithi, nakshatra, and yoga end-times. |
| TT | Terrestrial Time. |
| UTC | Coordinated Universal Time. |
| Varjyam | Inauspicious interval computed from nakshatra-based offsets. |
| Yoga | Panchangam limb based on the sum of Sun and Moon longitudes. |

### 8.2 Sample API Payloads

#### 8.2.1 Daily Panchangam Request

```http
GET /api/v1/daily-panchang/2027-04-07
Accept: application/json
```

#### 8.2.2 Daily Panchangam Response

```json
{
  "date": "2027-04-07",
  "weekday": "Wednesday",
  "location_context": {
    "name": "Rajahmundry",
    "latitude_deg": 17.0,
    "longitude_deg": 81.78,
    "timezone": "Asia/Kolkata"
  },
  "sun": {
    "sunrise_ist": "05:52",
    "sunset_ist": "18:12",
    "dina_pramanam_hours": 12.33
  },
  "panchanga": {
    "tithi": {
      "name": "Shukla Pratipada",
      "end_time_ist": "08:42"
    },
    "nakshatra": {
      "name": "Revati",
      "end_time_ist": "13:18"
    },
    "yoga": {
      "name": "Vishkambha",
      "end_time_ist": "22:05"
    },
    "karana": {
      "name": "Bava",
      "end_time_ist": "08:42"
    }
  },
  "periods": {
    "rahu_kalam": {
      "start_ist": "12:02",
      "end_ist": "13:34"
    },
    "yamaganda": {
      "start_ist": "07:24",
      "end_ist": "08:56"
    }
  },
  "message": null
}
```

Note: Values above are sample payload shapes for API contract discussion. Production values must come from the approved backend and source data.

#### 8.2.3 Unsupported Date Response

```json
{
  "date": "2029-01-01",
  "message": "Requested date is outside the supported source-data range.",
  "location_context": {
    "name": "Rajahmundry",
    "latitude_deg": 17.0,
    "longitude_deg": 81.78
  }
}
```

#### 8.2.4 Pata Verification Update Request

```http
PUT /api/v1/patas/verify/12
Content-Type: application/json
Authorization: Bearer <token>
```

```json
{
  "status": "approved",
  "reviewer_id": "reviewer-123",
  "comment": "Classification and timing accepted after source comparison.",
  "source": "pos_pdf",
  "reviewed_at": "2027-06-15T10:30:00Z"
}
```

#### 8.2.5 Pata Verification Response

```json
{
  "index": 12,
  "status": "approved",
  "reviewer_id": "reviewer-123",
  "comment": "Classification and timing accepted after source comparison.",
  "updated_at": "2027-06-15T10:30:01Z",
  "audit_id": "audit-98765"
}
```

#### 8.2.6 Webhook Payload Example

```json
{
  "event": "review.pata_verification_changed",
  "event_id": "evt_01HZXAMPLE",
  "occurred_at": "2027-06-15T10:30:01Z",
  "actor": {
    "user_id": "reviewer-123",
    "role": "internal_reviewer"
  },
  "data": {
    "pata_index": 12,
    "status": "approved",
    "source": "pos_pdf"
  },
  "signature_version": "v1"
}
```

### 8.3 Text Data Flow Diagrams

#### 8.3.1 Read-Only Daily Lookup

```text
[User Browser]
  -> date, locale, tab state
[Frontend Router and State Store]
  -> GET /api/v1/daily-panchang/{date}
[Panchangam API]
  -> sequential database queries
[PostgreSQL Astro DB]
  -> source-backed records
[Panchangam API]
  -> calculated response with location_context
[Frontend Formatter]
  -> locale catalogue + Data namespace mapping
[Rendered Daily Panchangam Tab]
```

#### 8.3.2 Pata Review and Verification

```text
[Reviewer]
  -> selects source/interpolation
[Pata Events Tab]
  -> GET /api/v1/patas
[Pata Engine]
  -> POS.OUT / Moon PDF / XLSX / Horizons source
  -> declination series
  -> event detection and classification
[Pata Events Tab]
  -> event list and detail view
[Reviewer]
  -> approval/rejection/comment
[Verification API]
  -> writes verification record
[Audit Log]
  -> signed webhook notification
```

#### 8.3.3 Print Export

```text
[Publisher]
  -> selects date range, locale, layout
[Print & Export Tab]
  -> requests required APIs
[Backend APIs]
  -> daily data, pata data, lagna data as needed
[Print Model Builder]
  -> normalizes fields and checks completeness
[Print Preview]
  -> user confirms
[Browser Print / Export]
  -> completion webhook
```

### 8.4 Wireframes and Mockups

#### 8.4.1 Overall Application Shell

```text
+--------------------------------------------------------------------------------+
| Universal Panchangam                         [Date Picker] [Locale] [User/Menu] |
+--------------------------------------------------------------------------------+
| Dashboard | Daily | Calendar | Transits | Pata | Lagna | Source | Print | Admin |
+--------------------------------------------------------------------------------+
|                                                                                |
| Active tab content                                                              |
|                                                                                |
| - Primary controls at top                                                       |
| - Sub-tabs below controls                                                       |
| - Main data region                                                              |
| - Right-side or inline source/status panel where needed                         |
|                                                                                |
+--------------------------------------------------------------------------------+
| Status: API healthy | Data range: 2027-03-28 to 2028-04-11 | Timezone: IST      |
+--------------------------------------------------------------------------------+
```

#### 8.4.2 Daily Panchangam Tab

```text
+--------------------------------------------------------------------------------+
| Daily Panchangam: 2027-04-07                         [Print] [Export] [Refresh] |
+--------------------------------------------------------------------------------+
| Panchanga Limbs | Day Timings | Periods | Masa & Year | Detail Trace           |
+--------------------------------------------------------------------------------+
| Tithi        | Shukla Pratipada        | Ends 08:42 IST                       |
| Nakshatra    | Revati                   | Ends 13:18 IST                       |
| Yoga         | Vishkambha               | Ends 22:05 IST                       |
| Karana       | Bava                     | Ends 08:42 IST                       |
+--------------------------------------------------------------------------------+
| Sunrise 05:52 | Sunset 18:12 | Rahu Kalam 12:02-13:34 | Gulika ...           |
+--------------------------------------------------------------------------------+
| Source Trace: daily-panchang route, TNY table, POS.OUT, calculated sun times    |
+--------------------------------------------------------------------------------+
```

#### 8.4.3 Calendar Month Tab

```text
+--------------------------------------------------------------------------------+
| Calendar                                           [< Prev] April 2027 [Next >] |
+--------------------------------------------------------------------------------+
| Month View | Week View | Date Search | Festival Markers                       |
+--------------------------------------------------------------------------------+
| Sun      Mon      Tue      Wed      Thu      Fri      Sat                       |
|          1        2        3        4        5        6                         |
| 7        8        9        10       11       12       13                        |
| [Tithi]  [Tithi]  [Tithi]  [Tithi]  [Tithi]  [Tithi]  [Tithi]                  |
| ...                                                                            |
+--------------------------------------------------------------------------------+
| Legend: complete | partial | unsupported | API error                            |
+--------------------------------------------------------------------------------+
```

#### 8.4.4 Pata Events Tab

```text
+--------------------------------------------------------------------------------+
| Pata Events                       Source [pos_pdf v] Interp [linear v] [Reload] |
+--------------------------------------------------------------------------------+
| Event List | Event Detail | Series Review | Source Comparison | Verification   |
+--------------------------------------------------------------------------------+
| # | Date/Time Madhya UTC | Type       | Sparsha | Moksha | Status             |
| 1 | 2027-..              | Vyatipata  | ...     | ...    | Pending            |
| 2 | 2027-..              | Vaidhriti  | ...     | ...    | Approved           |
+--------------------------------------------------------------------------------+
| Detail Panel: gap curve, gola, ayana, source basis, classification explanation  |
+--------------------------------------------------------------------------------+
| [Approve] [Reject] [Request Review] Comment: ________________________________   |
+--------------------------------------------------------------------------------+
```

#### 8.4.5 Print Preview Tab

```text
+--------------------------------------------------------------------------------+
| Print & Export                   Layout [Daily v] Locale [Telugu v] [Generate] |
+--------------------------------------------------------------------------------+
| Daily Print | Monthly Print | Event Export | Preview Settings                  |
+--------------------------------------------------------------------------------+
| Preview                                                                        |
| +--------------------------------------------------------------------------+   |
| | Printable day layout with fixed headers, Panchangam table, and periods   |   |
| | No overlapping text; next-day times clearly marked                       |   |
| +--------------------------------------------------------------------------+   |
+--------------------------------------------------------------------------------+
| Completeness: 96% | Warnings: Moon timing unavailable | [Print] [Export JSON]  |
+--------------------------------------------------------------------------------+
```

### 8.5 Calculation Reference Summary

| Area | Formula / Rule |
|---|---|
| Rasi | `floor(nirayana_longitude / 30) + 1` |
| Nakshatra | `floor(nirayana_longitude / 13.3333333333) + 1` |
| Pada | `floor((longitude % 13.3333333333) / 3.3333333333) + 1` |
| Ketu | `(rahu + 180) mod 360` |
| Ghatika | `hours / 0.4` |
| Pata gap | `abs(sun_declination) - abs(moon_declination)` |
| Varjyam scaling | `offset_hours = table_ghati * ((duration_hours * 2.5) / 60) * 0.4` |
| Longitude normalization | `((longitude % 360) + 360) % 360` |

### 8.6 Open Questions

| ID | Question | Owner |
|---|---|---|
| OQ-1 | Which identity provider will be used for administrative authentication? | Product / Security |
| OQ-2 | What is the final approved visual style for Telugu print layouts? | Product / Design |
| OQ-3 | Which webhook consumers must be supported in the pilot release? | Product / Engineering |
| OQ-4 | Should public users be allowed to save preferences locally? | Product / Legal |
| OQ-5 | What is the authoritative publication cutoff date for pata verification? | Product / Domain Expert |
