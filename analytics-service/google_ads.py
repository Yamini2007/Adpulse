"""Google Ads adapter. MODE=mock (default) or live. Live mode is NOT verified against a real account."""
import os
import random
from datetime import date, timedelta

QUERY = """SELECT campaign.name, segments.date, metrics.impressions, metrics.clicks,
metrics.conversions, metrics.cost_micros, metrics.conversions_value
FROM campaign WHERE segments.date DURING LAST_30_DAYS"""
KEYS = ["DEVELOPER_TOKEN", "CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN", "CUSTOMER_ID"]


class AdsError(Exception):
    pass


def status() -> dict:
    mode = os.getenv("GOOGLE_ADS_MODE", "mock")
    missing = [f"GOOGLE_ADS_{k}" for k in KEYS if not os.getenv(f"GOOGLE_ADS_{k}")]
    return {
        "mode": mode,
        "configured": mode == "mock" or len(missing) == 0,
        "missing_settings": missing if mode == "live" else [],
        "live_verified": False,
    }


def mock_rows(external_id: str | None = None, campaign: str = "MOCK Search", region: str = "South"):
    rng = random.Random(1)
    ext = external_id or campaign
    return [
        dict(
            external_id=ext,
            campaign=campaign,
            region=region,
            day=date.today() - timedelta(30 - i),
            impressions=rng.randint(9500, 10500),
            clicks=rng.randint(290, 310),
            conversions=rng.randint(28, 32),
            cost=3000.0,
            revenue=12000.0,
        )
        for i in range(30)
    ]


def live_rows():
    missing = [k for k in KEYS if not os.getenv("GOOGLE_ADS_" + k)]
    if missing:
        raise AdsError("Missing settings: " + ", ".join("GOOGLE_ADS_" + k for k in missing))
    try:
        from google.ads.googleads.client import GoogleAdsClient

        config = {k.lower(): os.environ["GOOGLE_ADS_" + k] for k in KEYS[:4]}
        client = GoogleAdsClient.load_from_dict({**config, "use_proto_plus": True})
        # The client library refreshes OAuth tokens and pages through results
        stream = client.get_service("GoogleAdsService").search_stream(
            customer_id=os.environ["GOOGLE_ADS_CUSTOMER_ID"], query=QUERY
        )
        return [
            dict(
                external_id=r.campaign.name,
                campaign=r.campaign.name,
                region=os.getenv("GOOGLE_ADS_REGION", "Unknown"),
                day=r.segments.date,
                impressions=r.metrics.impressions,
                clicks=r.metrics.clicks,
                conversions=round(r.metrics.conversions),
                cost=r.metrics.cost_micros / 1e6,
                revenue=r.metrics.conversions_value,
            )
            for batch in stream
            for r in batch.results
        ]
    except Exception as e:  # auth, quota, network or missing library
        raise AdsError(f"Google Ads request failed: {type(e).__name__}") from e


def fetch(external_id: str | None = None, campaign: str = "MOCK Search", region: str = "South"):
    mode = os.getenv("GOOGLE_ADS_MODE", "mock")
    return mode, live_rows() if mode == "live" else mock_rows(external_id=external_id, campaign=campaign, region=region)
