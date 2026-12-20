# API Documentation

Interactive OpenAPI / Swagger UI is available on the Java backend at `http://localhost:8080/swagger-ui.html` (and raw spec at `/v3/api-docs`).

## Public & Authenticated Java Endpoints (`/api/v1`)

All endpoints except `/api/v1/auth/**`, `/swagger-ui.html`, `/swagger-ui/**`, and `/v3/api-docs/**` require `Authorization: Bearer <jwt>`.

| Method | Path | Description |
| :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Register a new user (`email`, `password` 8-64 chars) |
| `POST` | `/api/v1/auth/login` | Authenticate and receive `{ "token": "..." }` |
| `GET` | `/api/v1/advertisers` | List advertisers owned by caller |
| `POST` | `/api/v1/advertisers` | Create an advertiser |
| `PUT` | `/api/v1/advertisers/{id}` | Update an owned advertiser |
| `DELETE` | `/api/v1/advertisers/{id}` | Delete an owned advertiser |
| `GET` | `/api/v1/campaigns` | List owned campaigns (filters: `advertiserId`, `status`, `region`) |
| `POST` | `/api/v1/campaigns` | Create campaign (optional `externalId`, auto-generated if omitted) |
| `GET` | `/api/v1/campaigns/{id}` | Get owned campaign details |
| `PUT` | `/api/v1/campaigns/{id}` | Update owned campaign |
| `DELETE` | `/api/v1/campaigns/{id}` | Delete owned campaign |
| `GET` | `/api/v1/analytics` | Scoped dashboard metrics (filters: `start`, `end`, `region`) |
| `GET` | `/api/v1/analytics/campaigns/{id}` | Per-campaign time series, KPIs, and alerts |
| `POST` | `/api/v1/analytics/demo` | Create 5 sample campaigns for caller and ingest 30 days of metrics |
| `POST` | `/api/v1/analytics/sync` | Trigger Google Ads sync (mock or live) for caller |
| `GET` | `/api/v1/analytics/integration` | Google Ads mode, MongoDB status, and thresholds (no secrets) |
| `GET` | `/api/v1/analytics/ingestions` | Paginated ingestion history (`limit`, `offset`) |
| `GET` | `/api/v1/analytics/thresholds` | View anomaly detection thresholds |
| `PUT` | `/api/v1/analytics/thresholds` | Update anomaly detection thresholds |
| `GET` | `/api/v1/alerts` | List scoped alerts (filters: `campaign`, `severity`, `status`, `start`, `end`) |
| `PATCH` | `/api/v1/alerts/{id}/read` | Mark an owned alert as `READ` |
| `PATCH` | `/api/v1/alerts/{id}/resolve` | Mark an owned alert as `RESOLVED` |
| `GET` | `/api/v1/recommendations` | Prioritized recommendations from anomalies (`status`, `severity`) |

## Internal Python FastAPI Endpoints (Port 8000)

Not published in Docker Compose. Protected by `X-Internal-Secret` header matching `ANALYTICS_INTERNAL_SECRET`:
- `GET /health` (unauthenticated health check)
- `POST /api/v1/ingest`, `POST /api/v1/demo`, `POST /api/v1/sync/google-ads`
- `GET /api/v1/dashboard`, `POST /api/v1/dashboard/query`
- `GET /api/v1/alerts`, `POST /api/v1/alerts/query`, `PATCH /api/v1/alerts/{id}/read`, `PATCH /api/v1/alerts/{id}/resolve`
- `GET /api/v1/recommendations`, `POST /api/v1/recommendations/query`
- `GET/PUT /api/v1/config/thresholds`, `GET /api/v1/integration/status`, `GET /api/v1/ingestions`
