# Current Application Inventory

Status: **Draft; derived from repository inspection on 2026-12-13**

## Product shape

Project 1 is a multilingual Panchangam web application backed by a Python/FastAPI service, PostgreSQL data loaded from fixed-width astronomy/almanac sources, and a Next.js web client. It also has a GCP deployment path, a small unused/vestigial gateway, a stub AI service, and an untouched Expo template. Two app directories are described by repository instructions as submodules with no `.gitmodules`/remotes; confirm their current delivery/recovery status before using them as migration sources.

## Web screens observed in `apps/web-client/src/app`

| Screen/route | Capability evidenced by name and source | Suggested disposition |
|---|---|---|
| `/` | Main Panchangam application/dashboard | Investigate detailed workflows; candidate Keep |
| `/panchang-table` | Table/calendar-oriented Panchangam view | Investigate / likely Keep |
| `/festival-catalog` | Festival catalogue | Investigate desired static vs rule-driven behavior |
| `/planet-transits` | Planetary transit exploration | Keep if user-valued |
| `/patas` | Pāta event review/exploration | Keep; verify review roles and scientific interpretation |
| `/lagna-periods` | Ascendant period calculation view | Investigate location/method expectations |
| `/sun-times` | Sunrise/sunset and related solar timings | Likely Keep |
| `/ephemeris-desk` | Raw/source astronomy inspection | Likely internal/reviewer capability |
| `/printed-layout` | Printable/export layout | Likely Keep; establish target formats |
| `/varsha-danyadhi` | Traditional annual prognostic calculation | Domain review required |
| `/web-scraping` | Compare scraped calendar values and source circuit breaker | Investigate whether retained; external scraping can be fragile |

The app also contains location selection, locale selection, Telugu numeral/time formatting, data-name localization, festival resolution, wall-calendar export, and spreadsheet/table export utilities.

## API inventory observed in `services/panchang-service/main.py`

| Route | Current purpose (high-level) | Data dependency / notes |
|---|---|---|
| `GET /health` | Liveness/status | No database query required |
| `GET /health/ready` | Database readiness | PostgreSQL required |
| `GET /api/v1/patas` | Pāta event list | Direct source-file engine; configurable declination source/options |
| `GET /api/v1/patas/series` | Pāta review series | Direct source-file engine |
| `GET /api/v1/patas/verify` | Read reviewer verdicts | PostgreSQL |
| `PUT /api/v1/patas/verify/{index}` | Save reviewer verdict | PostgreSQL; audit semantics require review |
| `GET /api/v1/ephemeris/{date_str}` | POS ephemeris records | PostgreSQL; truncated JD convention |
| `GET /api/v1/tny/{date_str}` | Pre-tabulated TNY records | PostgreSQL; full JD convention |
| `GET /api/v1/moon/{date_str}` | Moonrise/moonset records | PostgreSQL; station/source coverage gaps |
| `GET /api/v1/glonpt/{date_str}` | Tropical planetary positions | PostgreSQL; GLONPT coverage range |
| `GET /api/v1/sidereal/{date_str}` | Sidereal-time records | PostgreSQL; starts later than other data |
| `GET /api/v1/lagna` | Lagna/ascendant periods | PostgreSQL route; date is a query parameter; methods include analytic and Skyfield |
| `GET /api/v1/sun-times` | Bulk sunrise/sunset/day-length data | PostgreSQL and observer configuration |
| `GET /api/v1/daily-panchang/{date_str}` | Composite daily almanac response | PostgreSQL; multiple sequential queries; broad domain payload |
| `GET /api/v1/web-scraping/sources` | Scraper source list | External-source subsystem |
| `GET /api/v1/web-scraping/circuit-breaker/status` | Scraper circuit status | Operational subsystem |
| `POST /api/v1/web-scraping/circuit-breaker/reset` | Reset scraper circuit | Mutating operational endpoint; authorization deserves review |
| `GET /api/v1/web-scraping/data` | Fetch/cache scraped source data | External-source subsystem |
| `GET /api/v1/web-scraping/range-data` | Range of scraped values | External-source subsystem |
| `GET /api/v1/web-scraping/compare` | Compare one date with scraped result | External-source subsystem |
| `GET /api/v1/web-scraping/range-compare` | Compare date range | External-source subsystem |
| `GET /api/v1/varsha-danyadhi` | Varṣa-dānyādhi calculation | Domain formula and calendar inputs |
| `GET /api/v1/tarabalam-chandrabalam/evaluate` | Evaluate strength for inputs | Calculation endpoint |
| `GET /api/v1/tarabalam-chandrabalam/daily/{date_str}` | Daily strength values | Database-backed daily endpoint |
| `GET /api/v1/tarabalam-chandrabalam/range` | Range/filter favorable dates | Range calculation |

This list is based on route decorators. It is not a complete request/response contract. Before replacement, capture exact parameter schemas, status/error behavior, response JSON, auth policy, rate limits, and client dependencies from OpenAPI and frontend callers.

## Backend domain modules observed

Calculation modules include calendar systems, tithi/vara/yoga/nakṣatra/karana handling, Savana TNY formatting, sunrise/sunset, durmuhurtham, inauspicious periods, varjyam/amṛta, planetary transits, rāhu data, festival support, Ugādi resolution, tarabalam/chandrabalam, and year-dānyādhi. Separate engines implement pāta and lagna; scraper and timezone modules support external comparisons and localization.

## Data pipeline and sources

Eight parser modules cover AYSM, GLONPT, MOONRS, NPLN, PNM, POS, ST, and TNY source families. Pipeline files convert source rows to JSON and load PostgreSQL. `Docs/Data/readme.md` is the de-facto source schema reference. Runtime pāta and rāhu logic also reads source files directly. Some spreadsheet/PDF sources are reference or cross-check material, not necessarily ingested.

## Locale and output

Frontend locale catalogues exist for English, Telugu, and Romanized Telugu (`en`, `te`, `te-en`). The project instructions require UI labels through translations and backend domain names through a separate data-name mapping. Outputs include web views and print/export surfaces. Exact accessibility, print formats, user settings persistence, and supported browser matrix are not fully established here.

## Tests and evidence

Backend tests cover pāta engine/goldens, durmuhurtham, finalized festivals, varjyam regressions, Savana TNY, scraper persistence, tarabalam/chandrabalam, tithi validation, and varṣa-dānyādhi. Tests are evidence of intended behavior only where fixtures and assertions remain current; known stale golden files and incomplete edge coverage are listed in the review register.

## Operational topology (observed/instructions)

- FastAPI panchang service, PostgreSQL `astro_db`, Next.js web app.
- GCP scripts support Cloud Run/Cloud SQL deployment.
- Gateway is documented as vestigial; AI service is a hardcoded stub; user-service is empty.
- Data pipeline loader is append-only and database reset is destructive. New process must make ingestion idempotent and migration-safe.
- API has a CORS configuration caveat with wildcard origin plus credentials; resolve before public release.
