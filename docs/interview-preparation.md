# Interview Preparation Guide (AdPulse)

## 1. The Problem Solved
Digital marketing teams run campaigns across multiple regions and budgets. When a campaign's cost spikes, impressions drop, or ROAS (Return on Ad Spend) collapses, waiting until the end of the month wastes budget. AdPulse ingests daily ad metrics idempotently, computes KPIs (`CTR`, `CPC`, `CPA`, `ROAS`), detects abnormal changes automatically using **percentage change + z-score**, tracks alerts through a `NEW -> READ -> RESOLVED` workflow, and generates actionable optimization recommendations—all with strict per-user data isolation.

## 2. Why Each Technology Was Chosen
- **Angular 21**: Strongly typed SPA with standalone components, signals, route guards, and HTTP interceptors for clean JWT handling and interactive Chart.js visualizations.
- **Java 21 Spring Boot**: Mature enterprise API gateway and identity layer—handles BCrypt password hashing, HS256 JWT issuance/validation, DTO validation, Flyway schema migrations, and OpenAPI/Swagger documentation.
- **Python FastAPI**: Concise, fast service for numeric analytics (`statistics.mean`, `stdev`), Pydantic record validation, and integrating with the official `google-ads` Python SDK.
- **PostgreSQL 16**: Relational integrity for `users`, `advertisers`, `campaigns` (with `UNIQUE(advertiser_id, name)` and `external_id`), and fast SQL upserts/aggregations for `daily_metrics` and `alerts`.
- **MongoDB 8**: Schema-flexible document store for raw ingestion payloads (`adpulse.ingestions`) so engineers can audit or debug exact incoming records without altering SQL tables.
- **dbt**: Separates analytics SQL transformations (`stg_daily_metrics`, `campaign_performance`) and data quality tests (`not_null`, `unique`) from application code.

## 3. How Angular Talks to Java and Java to Python
1. Angular calls `/api/v1/*` on the same origin (`nginx.conf` in Docker or `proxy.json` in `ng serve`), which forwards requests to Spring Boot on port `8080`.
2. Angular's `jwtInterceptor` attaches `Authorization: Bearer <token>` on all non-`/auth/` requests and redirects to `/login` on `401`.
3. Spring Boot validates the JWT, extracts `Principal.getName()` (user email), looks up only that user's campaigns in PostgreSQL, and forwards their `externalId` list to Python (`http://api:8000`) over **HTTP/1.1** (`JdkClientHttpRequestFactory`) with the `X-Internal-Secret` header.
4. Python is **never exposed publicly** (port 8000 is not published in `docker-compose.yml`), so clients cannot bypass Java's JWT or ownership checks.

## 4. Why Both PostgreSQL and MongoDB?
Metrics (`impressions`, `clicks`, `cost`, `revenue`) have a fixed schema and need primary-key upserts and SQL aggregations—PostgreSQL is ideal. Raw ingestion payloads are variable-length JSON batches kept for audit/debugging—MongoDB stores them as self-contained documents (`received_at`, `records`, `payload`). If `MONGO_URL` is configured and MongoDB is down, Python fails fast with HTTP `503` before writing to PostgreSQL.

## 5. How Ingestion & Duplicate Prevention Work
`daily_metrics` has a composite primary key `(external_id, day)`. Ingestion uses `INSERT ... ON CONFLICT(external_id, day) DO UPDATE`, making every ingestion **idempotent**: re-sending or retrying a batch updates the row instead of creating duplicates. Similarly, `alerts` uses `ON CONFLICT(external_id, metric, alert_date) DO UPDATE` while preserving `status`, `read_at`, and `resolved_at` so resolved alerts stay resolved.

## 6. How Anomaly Detection Works (% Change + Z-Score)
For each campaign (`external_id`), `engine.py` compares the **latest day** against the **previous 14 days** (requiring at least 7 days of history):
1. Compute derived metrics (`CTR`, `CPC`, `CPA`, `ROAS`) safely (`div` returns `None` on divide-by-zero).
2. Calculate **percentage change**: `(observed - avg) / avg * 100`.
3. Calculate **z-score**: `(observed - avg) / stdev`.
4. An alert fires **only if BOTH** conditions hold in the "bad" direction (e.g., `cost`, `cpc`, `cpa` going up; `impressions`, `roas` going down):
   - `% change` exceeds the configured threshold (e.g. `+30%` for CPC, `-25%` for ROAS).
   - `z-score >= 2.0` (at least 2 standard deviations from that campaign's normal baseline).
- **Why both?** Percentage change alone fires on naturally noisy campaigns; z-score alone fires on tiny changes in flat campaigns. Combining both keeps alerts explainable and low-noise.

## 7. How the Google Ads Adapter & OAuth 2.0 Work
`google_ads.py` implements an adapter with `GOOGLE_ADS_MODE=mock` (default) or `live`:
- Both modes return the exact same normalized row shape.
- In **live mode** (unverified without real credentials), the `google-ads` library uses **OAuth 2.0** (`client_id`, `client_secret`, `refresh_token`) to exchange the refresh token for a short-lived access token, and authenticates API calls with `developer_token` and `customer_id`.
- `metrics.cost_micros` is divided by `1e6` to convert millionths into currency units.
- **When Google Ads is unavailable** (missing credentials, quota, or network error), `google_ads.py` raises `AdsError`, FastAPI returns HTTP `502`, Java returns `502`, and nothing is written to PostgreSQL or MongoDB.

## 8. Challenges Solved & Current Limitations
- **Challenges solved**: Replaced global campaign-name uniqueness with per-advertiser uniqueness + `external_id` so multiple users can run `"Load sample data"` independently; fixed Java 21 `HttpURLConnection` lacking `PATCH` support by switching `RestClient` to `JdkClientHttpRequestFactory` pinned to HTTP/1.1; secured Python with `X-Internal-Secret` and removed its public port.
- **Limitations**: Google Ads live mode is unverified without a real account; anomaly detection evaluates only the latest day and does not model day-of-week seasonality; no distributed transaction across MongoDB and PostgreSQL (if SQL fails after Mongo succeeds, the raw doc remains, and retrying is safe due to SQL upserts).

---

## 9. 25 Likely Interview Questions & Answers

1. **Q: Why split the backend into Java Spring Boot and Python FastAPI instead of using just one?**
   **A:** Java Spring Boot excels at enterprise auth (JWT/OAuth2 resource server), DTO validation, Flyway migrations, and strict CRUD/ownership boundaries. Python FastAPI excels at numeric analytics, rapid data validation with Pydantic, and integrating with Python-first SDKs like `google-ads`.
2. **Q: How do you prevent User A from seeing User B's metrics or alerts?**
   **A:** Java extracts the caller's email from the verified JWT (`Principal.getName()`), queries only campaigns owned by that user in PostgreSQL, and passes only their `externalId`s to Python. Python is not publicly exposed and requires `X-Internal-Secret`.
3. **Q: Why did you add `external_id` instead of matching campaigns by name?**
   **A:** Matching by name forced campaign names to be globally unique across all users. Using `external_id` plus `UNIQUE(advertiser_id, name)` lets different users have campaigns with the same name (like `"DEMO High CPC"`) without colliding or leaking data.
4. **Q: What makes ingestion idempotent?**
   **A:** `daily_metrics` has primary key `(external_id, day)` and uses `ON CONFLICT ... DO UPDATE`, so retrying a failed batch updates existing rows rather than double-counting.
5. **Q: Why compute CTR, CPC, CPA, and ROAS from summed totals rather than averaging daily ratios?**
   **A:** Averaging daily ratios gives low-traffic days the same weight as high-traffic days (Simpson's paradox). Summing numerators and denominators first gives the true weighted ratio.
6. **Q: Why require both percentage change AND z-score >= 2 for anomaly detection?**
   **A:** Percentage change ignores a campaign's normal volatility, while z-score flags tiny absolute changes if historical variance is near zero. Requiring both reduces false positives.
7. **Q: How does alert status persistence handle re-ingestion?**
   **A:** `alerts` upserts on `(external_id, metric, alert_date)` and updates `observed`, `expected`, `severity`, `reason`, and `updated_at`, while intentionally preserving `status`, `read_at`, and `resolved_at` so a resolved alert isn't reopened by a re-sync.
8. **Q: Why use both PostgreSQL and MongoDB?**
   **A:** PostgreSQL handles structured relational data and SQL aggregations; MongoDB stores raw, schema-flexible ingestion payloads for debugging and auditability.
9. **Q: What happens if MongoDB is down when an ingestion arrives?**
   **A:** Python writes to MongoDB first; `store.py` catches `PyMongoError` and returns HTTP `503` before any SQL write occurs, avoiding silent data loss.
10. **Q: What if MongoDB succeeds and PostgreSQL fails?**
    **A:** There is no two-phase commit across MongoDB and PostgreSQL. The raw payload remains in MongoDB for audit, and retrying the ingestion is safe because the PostgreSQL write is an idempotent upsert.
11. **Q: How is the Python service protected from direct internet access?**
    **A:** Port `8000` is not published in `docker-compose.yml`, and all `/api/v1/*` routes validate the `X-Internal-Secret` header using constant-time `hmac.compare_digest`.
12. **Q: Why did `SimpleClientHttpRequestFactory` fail on `PATCH` in Java, and how did you fix it?**
    **A:** `SimpleClientHttpRequestFactory` uses `HttpURLConnection`, which rejects HTTP `PATCH`. Switching to `JdkClientHttpRequestFactory` with `HttpClient.Version.HTTP_1_1` supports `PATCH` while avoiding HTTP/2 upgrade issues with uvicorn.
13. **Q: Why use Flyway instead of `spring.jpa.hibernate.ddl-auto=update`?**
    **A:** `ddl-auto=update` is unsafe in production (it never drops columns/constraints cleanly and can't be version-reviewed). Flyway (`V1__init.sql`) with `ddl-auto=validate` guarantees the database schema matches JPA entities.
14. **Q: Why return DTOs instead of JPA entities from Spring controllers?**
    **A:** Returning entities risks leaking internal fields (like `passwordHash` or lazy-loaded relations), causes N+1/serialization issues, and couples the public API contract to database tables.
15. **Q: How does Angular handle JWTs and expired tokens?**
    **A:** `AuthService` stores the JWT in `sessionStorage`. `jwtInterceptor` attaches `Authorization: Bearer <token>` to API calls (excluding `/auth/*`) and redirects to `/login` on `401`. `authGuard` blocks unauthenticated route access.
16. **Q: What is the XSS trade-off of storing JWTs in `sessionStorage`?**
    **A:** `sessionStorage` clears when the tab closes, but any injected JS can read it. In production, an `HttpOnly`, `Secure`, `SameSite=Strict` cookie would mitigate XSS token theft.
17. **Q: How does OAuth 2.0 work in the Google Ads adapter?**
    **A:** The `google-ads` client uses `client_id`, `client_secret`, and a long-lived `refresh_token` to obtain short-lived access tokens from Google's OAuth server automatically, alongside the `developer_token`.
18. **Q: Why divide `cost_micros` by `1e6`?**
    **A:** Google Ads API reports monetary amounts in micros (one-millionth of the account currency) to avoid floating-point rounding issues.
19. **Q: What happens when Google Ads is unavailable or credentials are missing?**
    **A:** `google_ads.py` raises `AdsError`, FastAPI returns `502 Bad Gateway`, and no metrics are written.
20. **Q: How do you handle divide-by-zero in KPIs like CPC or ROAS?**
    **A:** Both Python (`div(a, b)`) and dbt (`nullif(sum(...), 0)`) return `None`/`NULL` instead of crashing or returning `0`, which would mislead users.
21. **Q: What does dbt add if FastAPI already computes metrics?**
    **A:** dbt provides version-controlled SQL views (`stg_daily_metrics`, `campaign_performance`) in an `analytics` schema with automated data tests (`not_null`, `unique`) for BI/warehouse consumers.
22. **Q: How did you test the Java-to-Python boundary without running Python?**
    **A:** Using **WireMock** in `ApiTest.java`, stubbing Python endpoints and asserting that Java sends the `X-Internal-Secret` header and handles responses/errors properly.
23. **Q: How do you avoid exposing secrets in the integration settings endpoint?**
    **A:** `GET /api/v1/integration/status` only returns `mode`, `configured` boolean, and the *names* of missing env vars—never secret values.
24. **Q: How does the "Load sample data" button work for multiple users?**
    **A:** Java creates 5 sample campaigns owned by the logged-in user (each with a unique `externalId`) and sends those `externalId`s to Python `/api/v1/demo`, so each user gets isolated sample data and alerts.
25. **Q: What would you add next if you had more time?**
    **A:** Day-of-week seasonality in anomaly detection, `HttpOnly` cookie auth, scheduled background Google Ads syncs, and running the full Playwright E2E suite in CI.
