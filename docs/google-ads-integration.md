# Google Ads Integration

AdPulse uses an adapter pattern in `analytics-service/google_ads.py` so the rest of the ingestion pipeline receives the same normalized row format regardless of whether `GOOGLE_ADS_MODE` is `mock` or `live`.

> **Important**: Live mode has **not** been verified against a real Google Ads account. It requires a Google Ads developer token, OAuth 2.0 client credentials, a refresh token, and a customer ID.

## Mock Mode (Default)

When `GOOGLE_ADS_MODE=mock`, `google_ads.fetch()` generates 30 days of deterministic synthetic metrics for `MOCK Search` in region `South`. Java's `AnalyticsService.syncGoogleAds()` creates/links the `MOCK Search` campaign for the logged-in user and ingests the rows into PostgreSQL and MongoDB.

## Live Mode (Unverified)

1. Install `analytics-service/requirements-live.txt` (`google-ads`).
2. Set `GOOGLE_ADS_MODE=live` and provide:
   - `GOOGLE_ADS_DEVELOPER_TOKEN`
   - `GOOGLE_ADS_CLIENT_ID`
   - `GOOGLE_ADS_CLIENT_SECRET`
   - `GOOGLE_ADS_REFRESH_TOKEN`
   - `GOOGLE_ADS_CUSTOMER_ID`
3. **OAuth 2.0 Flow**: The `google-ads` Python client exchanges the long-lived `refresh_token` with Google's OAuth 2.0 token endpoint using `client_id` and `client_secret` to obtain short-lived access tokens automatically, and sends the `developer_token` and `customer_id` on `GoogleAdsService.search_stream` GAQL requests.
4. **Unit Conversion**: Google Ads returns `metrics.cost_micros` (millionths of the account currency), which the adapter divides by `1e6` to convert to standard currency units.
5. **Failure Handling**: If credentials are missing or Google Ads returns an auth/quota/network error, `google_ads.py` raises `AdsError`, FastAPI returns HTTP `502` with a short non-secret error message, and no partial rows are written.
