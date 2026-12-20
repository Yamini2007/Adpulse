# Database Design

AdPulse uses **PostgreSQL 16** for relational entities, time-series metrics, and alert state, and **MongoDB 8** for raw ingestion audit documents.

## Table Ownership

| Owner | Store | Table / Collection | Purpose |
| :--- | :--- | :--- | :--- |
| Java (Flyway) | PostgreSQL | `users` | Registered user accounts (`email`, `password_hash`) |
| Java (Flyway) | PostgreSQL | `advertisers` | Advertisers owned by a user (`owner`) |
| Java (Flyway) | PostgreSQL | `campaigns` | Campaigns with `external_id`, `UNIQUE(advertiser_id, name)` |
| Python | PostgreSQL | `daily_metrics` | Daily ad metrics, PK `(external_id, day)` |
| Python | PostgreSQL | `alerts` | Detected anomalies (`NEW`, `READ`, `RESOLVED`) with timestamps |
| Python | PostgreSQL | `raw_payloads` | Fallback raw payload log when `MONGO_URL` is unset |
| Python | MongoDB | `adpulse.ingestions` | Raw ingestion documents (`received_at`, `records`, `payload`) |
| dbt | PostgreSQL (`analytics`) | `stg_daily_metrics`, `campaign_performance` | Transformed SQL views |

## Key Design Decisions

- **Per-Advertiser Campaign Uniqueness + `external_id`**: Campaigns are unique per `(advertiser_id, name)` instead of globally unique, and each campaign has an `external_id` that links it to `daily_metrics` and `alerts`. Two users can both have `"Holiday Promo"` or `"DEMO High CPC"` without colliding or seeing each other's metrics.
- **Idempotent Upserts**: `daily_metrics` uses `ON CONFLICT(external_id, day) DO UPDATE`, and `alerts` uses `ON CONFLICT(external_id, metric, alert_date) DO UPDATE` (preserving `status`, `read_at`, and `resolved_at` so re-ingesting never resets a resolved alert back to `NEW`).
- **Flyway Migrations**: Java uses `spring.jpa.hibernate.ddl-auto=validate` with `V1__init.sql` so schema changes are explicit and version-controlled.
