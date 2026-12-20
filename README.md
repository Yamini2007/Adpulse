# AdPulse

AdPulse is a full-stack ad-campaign monitoring and anomaly-detection platform built with **Angular 21**, **Java 21 Spring Boot**, **Python FastAPI**, **PostgreSQL**, **MongoDB**, and **dbt**.

All demo and mock data is synthetic. **Google Ads live mode has not been verified against a real Google Ads account** (it requires a developer token, OAuth 2.0 credentials, and a customer ID).

## Architecture

`Angular (4200)` -> `Spring Boot (8080)` -> `FastAPI (internal port 8000, X-Internal-Secret)` -> `PostgreSQL` + `MongoDB`

- **Java (`backend/`)** owns `users`, `advertisers`, and `campaigns` (managed via Flyway migrations in `src/main/resources/db/migration/`). It handles registration, BCrypt password hashing, HS256 JWT authentication, ownership isolation, and OpenAPI/Swagger UI (`/swagger-ui.html`).
- **Python (`analytics-service/`)** owns `daily_metrics`, `raw_payloads`, and `alerts` in PostgreSQL, plus raw ingestion documents in MongoDB (`adpulse.ingestions`). It runs idempotent ingestion, explainable anomaly detection (% change + z-score), and optimization recommendations. Port 8000 is not published in Docker Compose and all `/api/v1/*` routes require `X-Internal-Secret` when `ANALYTICS_INTERNAL_SECRET` is set.
- **Angular (`frontend/`)** provides Login/Register, Dashboard (date/region filters, Chart.js trend chart, **Load sample data**), Campaigns & Advertisers management, Campaign Details (per-campaign chart), Alerts (NEW/READ/RESOLVED + history), Recommendations, Regional Analysis, and Integration Settings.
- **dbt (`dbt/`)** provides version-controlled staging and mart views (`stg_daily_metrics`, `campaign_performance`) with schema tests.
<img width="937" height="862" alt="image" src="https://github.com/user-attachments/assets/b3bbfd4e-ac36-4ceb-b81c-3c99a0bfdd09" />
<img width="922" height="852" alt="image" src="https://github.com/user-attachments/assets/fde66b07-2342-47c3-877e-22c4ba7c0c6b" />
<img width="928" height="632" alt="image" src="https://github.com/user-attachments/assets/aa300563-9c4b-4812-ae59-6ced526a67f4" />



## Quick Start (Windows, Docker Desktop)

1. Copy `.env.example` to `.env`:
   ```powershell
   copy .env.example .env
   ```
   Set `POSTGRES_PASSWORD` (letters and digits only), `JWT_SECRET` (32+ random characters), and `ANALYTICS_INTERNAL_SECRET` (random shared secret).
2. Start the stack:
   ```powershell
   docker compose up --build
   ```
3. Open `http://localhost:4200`, register a user, and log in.
4. Click **Load sample data** on the Dashboard to automatically create sample campaigns for your user and ingest 30 days of synthetic metrics with planted anomalies (or create your own advertisers and campaigns on the **Campaigns** page).

## API Summary (Java `/api/v1`)

- **Auth**: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`
- **Advertisers**: `GET/POST /api/v1/advertisers`, `PUT/DELETE /api/v1/advertisers/{id}`
- **Campaigns**: `GET/POST /api/v1/campaigns`, `GET/PUT/DELETE /api/v1/campaigns/{id}`
- **Analytics**: `GET /api/v1/analytics`, `GET /api/v1/analytics/campaigns/{id}`, `POST /api/v1/analytics/demo`, `POST /api/v1/analytics/sync`, `GET /api/v1/analytics/integration`, `GET /api/v1/analytics/ingestions`, `GET/PUT /api/v1/analytics/thresholds`
- **Alerts & Recommendations**: `GET /api/v1/alerts`, `PATCH /api/v1/alerts/{id}/read`, `PATCH /api/v1/alerts/{id}/resolve`, `GET /api/v1/recommendations`
- **OpenAPI / Swagger UI**: `http://localhost:8080/swagger-ui.html`

## Verification Status

- **Verified in this workspace**:
  - Java backend (`cd backend && mvn -B verify`): 3/3 tests passed (Flyway migrations on H2 PostgreSQL mode, JWT protection, CRUD, validation errors, ownership isolation, WireMock Java-to-Python proxy with `X-Internal-Secret`, OpenAPI `/v3/api-docs`).
  - Python analytics service (`cd analytics-service && .\.venv\Scripts\python.exe -m pytest -v`): 12/12 tests passed (idempotent ingestion, anomaly detection, date filters, mock sync, missing live credentials 502, `mongomock` paginated history, unreachable MongoDB 503, alerts lifecycle, recommendations, configurable thresholds, `X-Internal-Secret` auth).
  - Angular frontend (`cd frontend && npm run build && npm test`): production build succeeded; 5/5 Vitest unit tests passed (`AuthService`, `jwtInterceptor`, `authGuard`, `Login` form validation, `Manage` campaign form validation).
- **Not run in this workspace** (Docker Desktop daemon was not running in this environment):
  - `docker compose up --build`, live MongoDB container, Playwright E2E against Docker Compose (`e2e/e2e.spec.mjs`), and `dbt build` against Compose PostgreSQL.
  - Google Ads live mode (requires real Google Ads developer token, OAuth 2.0 credentials, and customer ID).

## Documentation

See `docs/` for detailed guides:
- [Architecture](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Documentation](docs/api-documentation.md)
- [Windows Setup Guide](docs/setup-guide-windows.md)
- [Google Ads Integration](docs/google-ads-integration.md)
- [Testing Guide](docs/testing-guide.md)
- [Interview Preparation](docs/interview-preparation.md)
