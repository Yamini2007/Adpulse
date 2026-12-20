import os
os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL", "sqlite:///test.db")
from fastapi.testclient import TestClient
from sqlalchemy import text
from app import app, db
from engine import get_thresholds, metrics, update_thresholds
import store

with db.begin() as conn:
    conn.execute(text("DELETE FROM daily_metrics"))
    conn.execute(text("DELETE FROM alerts"))
    conn.execute(text("DELETE FROM raw_payloads"))

c = TestClient(app)


def test_demo_detects_planted_anomalies_and_is_idempotent():
    c.post("/api/v1/demo")
    c.post("/api/v1/demo")
    d = c.get("/api/v1/dashboard").json()
    found = {(a["campaign"], a["metric"]) for a in d["alerts"]}
    assert {
        ("DEMO High CPC", "cpc"),
        ("DEMO Low Impressions", "impressions"),
        ("DEMO Falling ROAS", "roas"),
        ("DEMO High Spend", "cost"),
    } <= found
    assert not any(n == "DEMO Normal" for n, _ in found)
    assert len(d["daily"]) == 30
    assert d["totals"]["impressions"] < 1_600_000  # no duplicates


def test_invalid_record_rejected():
    bad = dict(
        campaign="x", region="r", day="2026-01-01", impressions=1,
        clicks=5, conversions=0, cost=1, revenue=0,
    )
    assert c.post("/api/v1/ingest", json=[bad]).status_code == 422


def test_divide_by_zero():
    m = metrics(dict(impressions=0, clicks=0, conversions=0, cost=0, revenue=0))
    assert m["ctr"] is m["cpc"] is m["cpa"] is m["roas"] is None


def test_date_filter():
    c.post("/api/v1/demo")
    d = c.get("/api/v1/dashboard?start=2026-11-10&end=2026-11-12").json()
    assert list(d["daily"]) == ["2026-11-10", "2026-11-11", "2026-11-12"]
    assert c.get("/api/v1/dashboard?start=2026-11-12&end=2026-11-10").status_code == 400


def test_mock_sync_and_missing_live_credentials(monkeypatch):
    assert c.post("/api/v1/sync/google-ads").json() == {"mode": "mock", "processed": 30}
    monkeypatch.setenv("GOOGLE_ADS_MODE", "live")
    r = c.post("/api/v1/sync/google-ads")
    assert r.status_code == 502 and "Missing settings" in r.json()["detail"]


def test_mongo_stores_history_paginated(monkeypatch):
    import mongomock

    fake = mongomock.MongoClient().db.ingestions
    monkeypatch.setenv("MONGO_URL", "mongodb://test")
    monkeypatch.setattr(store, "collection", lambda: fake)
    c.post("/api/v1/demo")
    page = c.get("/api/v1/ingestions?limit=1&offset=0").json()
    assert page["total"] >= 1
    assert page["limit"] == 1
    assert page["offset"] == 0
    assert page["items"][0]["records"] == 150
    assert fake.find_one()["payload"][0]["campaign"] == "DEMO Normal"


def test_mongo_unreachable_returns_503(monkeypatch):
    from pymongo.errors import ServerSelectionTimeoutError

    monkeypatch.setenv("MONGO_URL", "mongodb://127.0.0.1:27999")
    monkeypatch.setattr(store, "collection", lambda: (_ for _ in ()).throw(ServerSelectionTimeoutError("down")))
    r = c.post("/api/v1/demo")
    assert r.status_code == 503
    assert "MongoDB is unavailable" in r.json()["detail"]


def test_scoped_dashboard():
    c.post("/api/v1/demo")
    q = lambda names: c.post("/api/v1/dashboard/query", json={"campaigns": names}).json()
    assert list(q(["DEMO High CPC"])["campaigns"]) == ["DEMO High CPC"]
    assert q([])["campaigns"] == {} and q([])["alerts"] == []


def test_alerts_lifecycle_and_filters():
    c.post("/api/v1/demo")
    alerts = c.get("/api/v1/alerts?severity=HIGH").json()
    all_alerts = c.get("/api/v1/alerts").json()
    assert len(all_alerts) >= 4
    first = all_alerts[0]
    assert first["status"] in ("NEW", "READ", "RESOLVED")

    read_res = c.patch(f"/api/v1/alerts/{first['id']}/read").json()
    assert read_res["status"] in ("READ", "RESOLVED")
    assert read_res["read_at"] is not None

    resolved_res = c.patch(f"/api/v1/alerts/{first['id']}/resolve").json()
    assert resolved_res["status"] == "RESOLVED"
    assert resolved_res["resolved_at"] is not None

    # Re-ingesting demo data preserves RESOLVED status
    c.post("/api/v1/demo")
    after = c.get("/api/v1/alerts?status=RESOLVED").json()
    assert any(a["id"] == first["id"] for a in after)
    assert isinstance(alerts, list)


def test_recommendations_from_anomalies():
    c.post("/api/v1/demo")
    recs = c.get("/api/v1/recommendations").json()
    assert len(recs) >= 4
    sample = recs[0]
    assert {"metric", "reason", "action", "severity", "campaign"} <= set(sample.keys())


def test_configurable_thresholds():
    original = get_thresholds()
    try:
        r = c.put("/api/v1/config/thresholds", json={"cpc": 999.0})
        assert r.status_code == 200
        assert r.json()["cpc"] == 999.0
        assert c.get("/api/v1/config/thresholds").json()["cpc"] == 999.0
    finally:
        update_thresholds(original)


def test_internal_secret_auth(monkeypatch):
    monkeypatch.setenv("ANALYTICS_INTERNAL_SECRET", "top-secret-123")
    assert c.get("/health").status_code == 200
    assert c.get("/api/v1/integration/status").status_code == 401
    assert c.get("/api/v1/integration/status", headers={"X-Internal-Secret": "wrong"}).status_code == 401
    ok = c.get("/api/v1/integration/status", headers={"X-Internal-Secret": "top-secret-123"})
    assert ok.status_code == 200
    body = ok.json()
    assert body["mode"] == "mock"
    assert "live_verified" in body
