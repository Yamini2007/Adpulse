# Architecture

AdPulse separates **user/campaign management** (Java Spring Boot) from **time-series analytics & anomaly detection** (Python FastAPI), while keeping all client traffic routed through Spring Boot.

```mermaid
flowchart LR
  User["Browser (Angular 21 SPA :4200)"] -->|"/api/v1/* + Bearer JWT"| Nginx["Nginx / Angular Dev Proxy"]
  Nginx -->|"HTTP :8080"| Java["Java 21 Spring Boot Backend"]
  Java -->|"JPA + Flyway (users, advertisers, campaigns)"| PG[("PostgreSQL 16")]
  Java -->|"HTTP/1.1 + X-Internal-Secret"| Python["Python FastAPI Analytics (:8000 internal)"]
  Python -->|"SQLAlchemy (daily_metrics, alerts, raw_payloads)"| PG
  Python -->|"PyMongo (raw ingestion docs)"| Mongo[("MongoDB 8")]
  Python -->|"Mock / Live GAQL"| GAds["Google Ads Adapter"]
  dbt["dbt-postgres"] -->|"Transforms daily_metrics -> analytics views"| PG
```

## Request & Data Flow

1. **Authentication**: Angular sends credentials to `/api/v1/auth/register` or `/api/v1/auth/login`. Spring Boot hashes passwords with BCrypt and issues a signed HS256 JWT.
2. **Ownership Scoping**: Angular's `jwtInterceptor` attaches `Authorization: Bearer <token>` to every `/api/v1/*` call. Spring Boot extracts `Principal.getName()` (user email), looks up only the campaigns owned by that user, and passes their `externalId` list to Python.
3. **Internal Service Security**: Port `8000` is not published in `docker-compose.yml`. Python validates the `X-Internal-Secret` header against `ANALYTICS_INTERNAL_SECRET` on all `/api/v1/*` endpoints.
4. **Ingestion & Anomaly Detection**: When data is ingested (`/demo`, `/sync`, or `/ingest`), Python writes the raw payload to MongoDB first (failing fast with `503` if MongoDB is configured but unreachable), upserts `daily_metrics` on `(external_id, day)`, and runs `detect()` to upsert `alerts` on `(external_id, metric, alert_date)`.
