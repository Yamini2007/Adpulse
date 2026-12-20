# Testing Guide

## 1. Python Analytics Tests (`pytest`)

```powershell
cd analytics-service
.\.venv\Scripts\python.exe -m pytest -v
```

Covers idempotent ingestion, anomaly detection, date filtering, divide-by-zero safety, mock Google Ads sync, missing live credentials (`502`), `mongomock` paginated history, unreachable MongoDB (`503`), alert lifecycle (`NEW`/`READ`/`RESOLVED`), recommendations, configurable thresholds, and `X-Internal-Secret` enforcement.

## 2. Java Backend Tests (`mvn -B verify`)

```powershell
cd backend
mvn -B verify
```

Runs Spring Boot `MockMvc` tests against H2 (in PostgreSQL mode with Flyway `V1__init.sql`) and **WireMock**:
- JWT protection (`401` without token)
- Register & login
- Advertiser and campaign CRUD + validation (`400`) + per-advertiser uniqueness (`409`)
- Ownership isolation between two users (`404` when User B accesses User A's resources)
- Java-to-Python proxy with `X-Internal-Secret` header and `PATCH` alert actions
- OpenAPI `/v3/api-docs` availability

## 3. Angular Unit Tests (`Vitest`)

```powershell
cd frontend
npm test
```

Runs 5 Vitest unit tests in `src/app.spec.ts` covering `AuthService`, `jwtInterceptor`, `authGuard`, `Login` form validation, and `Manage` campaign form validation.

## 4. End-to-End Playwright Test (Against Docker Compose)

With `docker compose up --build` running:

```powershell
cd e2e
npm install playwright
npx playwright install chromium
node e2e.spec.mjs
```

Exercises registration, login, advertiser & campaign creation, loading sample data, chart & alert rendering, region/date filtering, marking an alert read and resolved, logging out, and logging back in.

## 5. dbt Build (Against Compose PostgreSQL)

```powershell
pip install dbt-postgres
$env:PGPASSWORD="adpulsepass2026"
cd dbt
dbt build --profiles-dir .
```
