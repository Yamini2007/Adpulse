import hmac
import json
import logging
import os
import random
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import create_engine, inspect, text

from engine import detect, generate_recommendations, get_thresholds, metrics, update_thresholds
import google_ads
import store


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for key in ("method", "path", "status_code", "duration_ms"):
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        return json.dumps(payload)


def _configure_logging() -> logging.Logger:
    logger = logging.getLogger("adpulse")
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        logger.addHandler(handler)
    logger.setLevel(os.getenv("LOG_LEVEL", "INFO").upper())
    logger.propagate = False
    return logger


log = _configure_logging()

db = create_engine(os.getenv("DATABASE_URL", "sqlite:///adpulse.db"))


def _init_schema():
    is_pg = db.dialect.name == "postgresql"
    id_col = "SERIAL PRIMARY KEY" if is_pg else "INTEGER PRIMARY KEY AUTOINCREMENT"
    with db.begin() as c:
        c.execute(text("""CREATE TABLE IF NOT EXISTS daily_metrics(
          external_id VARCHAR(120) NOT NULL,
          campaign VARCHAR(120) NOT NULL,
          region VARCHAR(40) NOT NULL,
          day VARCHAR(10) NOT NULL,
          impressions INTEGER NOT NULL,
          clicks INTEGER NOT NULL,
          conversions INTEGER NOT NULL,
          cost FLOAT NOT NULL,
          revenue FLOAT NOT NULL,
          PRIMARY KEY(external_id, day))"""))
        cols = {col["name"] for col in inspect(c).get_columns("daily_metrics")}
        if "external_id" not in cols:
            c.execute(text("ALTER TABLE daily_metrics ADD COLUMN external_id VARCHAR(120)"))
            c.execute(text("UPDATE daily_metrics SET external_id = campaign WHERE external_id IS NULL"))
        c.execute(text("CREATE TABLE IF NOT EXISTS raw_payloads(received_at VARCHAR(40), body TEXT)"))
        c.execute(text(f"""CREATE TABLE IF NOT EXISTS alerts(
          id {id_col},
          external_id VARCHAR(120) NOT NULL,
          campaign VARCHAR(120) NOT NULL,
          metric VARCHAR(40) NOT NULL,
          observed FLOAT NOT NULL,
          expected FLOAT NOT NULL,
          severity VARCHAR(20) NOT NULL,
          alert_date VARCHAR(10) NOT NULL,
          reason TEXT NOT NULL,
          action TEXT NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'NEW',
          created_at VARCHAR(40) NOT NULL,
          updated_at VARCHAR(40) NOT NULL,
          read_at VARCHAR(40),
          resolved_at VARCHAR(40),
          UNIQUE(external_id, metric, alert_date))"""))


_init_schema()


def verify_internal_secret(x_internal_secret: str | None = Header(default=None)):
    expected = os.getenv("ANALYTICS_INTERNAL_SECRET", "")
    if expected and (not x_internal_secret or not hmac.compare_digest(x_internal_secret, expected)):
        raise HTTPException(401, "Invalid or missing internal secret")


class Record(BaseModel):
    external_id: str | None = Field(default=None, min_length=1, max_length=120)
    campaign: str = Field(min_length=1, max_length=120)
    region: str = Field(min_length=1, max_length=40)
    day: date
    impressions: int = Field(ge=0)
    clicks: int = Field(ge=0)
    conversions: int = Field(ge=0)
    cost: float = Field(ge=0, allow_inf_nan=False)
    revenue: float = Field(ge=0, allow_inf_nan=False)

    @model_validator(mode="after")
    def consistent(self):
        if self.clicks > self.impressions:
            raise ValueError("clicks cannot exceed impressions")
        return self


class Scope(BaseModel):
    campaigns: list[str] = Field(default_factory=list)
    external_ids: list[str] | None = None
    start: date | None = None
    end: date | None = None
    region: str | None = None


class DemoCampaign(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    external_id: str = Field(min_length=1, max_length=120)
    region: str = Field(min_length=1, max_length=40)


class DemoRequest(BaseModel):
    campaigns: list[DemoCampaign] | None = None


class SyncRequest(BaseModel):
    external_id: str | None = None
    campaign: str = "MOCK Search"
    region: str = "South"


class AlertQuery(BaseModel):
    external_ids: list[str] | None = None
    campaign: str | None = None
    severity: str | None = None
    status: str | None = None
    start: date | None = None
    end: date | None = None


class AlertActionScope(BaseModel):
    external_ids: list[str] | None = None


class ThresholdPatch(BaseModel):
    cost: float | None = Field(default=None, gt=0)
    impressions: float | None = Field(default=None, gt=0)
    cpc: float | None = Field(default=None, gt=0)
    cpa: float | None = Field(default=None, gt=0)
    roas: float | None = Field(default=None, gt=0)
    z_score: float | None = Field(default=None, gt=0)
    lookback_days: int | None = Field(default=None, ge=7, le=90)
    min_history_days: int | None = Field(default=None, ge=3, le=30)


app = FastAPI(title="AdPulse Analytics")


@app.middleware("http")
async def log_requests(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    ms = round((time.perf_counter() - t0) * 1000, 2)
    log.info(
        "http_request",
        extra={
            "method": request.method,
            "path": request.url.path,
            "status_code": response.status_code,
            "duration_ms": ms,
        },
    )
    return response


@app.get("/health")
def health():
    return {"status": "ok"}


def _sync_alerts_for_external_ids(conn, ext_ids: set[str], now_iso: str):
    for ext_id in sorted(ext_ids):
        rows = [
            dict(r)
            for r in conn.execute(
                text("SELECT * FROM daily_metrics WHERE external_id = :e ORDER BY day"),
                {"e": ext_id},
            ).mappings()
        ]
        if not rows:
            continue
        campaign_name = rows[-1]["campaign"]
        for a in detect(rows):
            conn.execute(
                text("""INSERT INTO alerts(
                    external_id, campaign, metric, observed, expected, severity,
                    alert_date, reason, action, status, created_at, updated_at
                  ) VALUES(
                    :external_id, :campaign, :metric, :observed, :expected, :severity,
                    :alert_date, :reason, :action, 'NEW', :now, :now
                  )
                  ON CONFLICT(external_id, metric, alert_date) DO UPDATE SET
                    campaign = excluded.campaign,
                    observed = excluded.observed,
                    expected = excluded.expected,
                    severity = excluded.severity,
                    reason = excluded.reason,
                    action = excluded.action,
                    updated_at = excluded.updated_at"""),
                {
                    "external_id": ext_id,
                    "campaign": campaign_name,
                    "metric": a["metric"],
                    "observed": a["observed"],
                    "expected": a["expected"],
                    "severity": a["severity"],
                    "alert_date": a["date"],
                    "reason": a["reason"],
                    "action": a["action"],
                    "now": now_iso,
                },
            )


def _ingest_records(records: list[Record]) -> dict:
    rows = [
        {
            **r.model_dump(),
            "external_id": r.external_id or r.campaign,
            "day": r.day.isoformat(),
        }
        for r in records
    ]
    received = datetime.now(timezone.utc).isoformat()
    store.save(received, rows)  # MongoDB first: if it is down, nothing is written
    with db.begin() as c:
        if not store.enabled():
            c.execute(
                text("INSERT INTO raw_payloads VALUES(:t,:b)"),
                {"t": received, "b": json.dumps(rows)},
            )
        if rows:
            c.execute(
                text("""INSERT INTO daily_metrics(
                    external_id, campaign, region, day, impressions, clicks, conversions, cost, revenue
                  ) VALUES(
                    :external_id, :campaign, :region, :day, :impressions, :clicks, :conversions, :cost, :revenue
                  )
                  ON CONFLICT(external_id, day) DO UPDATE SET
                    campaign=excluded.campaign,
                    region=excluded.region,
                    impressions=excluded.impressions,
                    clicks=excluded.clicks,
                    conversions=excluded.conversions,
                    cost=excluded.cost,
                    revenue=excluded.revenue"""),
                rows,
            )
            _sync_alerts_for_external_ids(c, {r["external_id"] for r in rows}, received)
    return {"processed": len(rows)}


@app.post("/api/v1/ingest", dependencies=[Depends(verify_internal_secret)])
def ingest(records: list[Record]):
    """Idempotent: re-sending an external_id/day updates it instead of duplicating."""
    return _ingest_records(records)


def load():
    with db.connect() as c:
        result = c.execute(text("SELECT * FROM daily_metrics ORDER BY external_id, day"))
        return [dict(r) for r in result.mappings()]


def build(start: date | None, end: date | None, names: set[str] | None = None,
          external_ids: set[str] | None = None, region: str | None = None):
    if start and end and start > end:
        raise HTTPException(400, "start must not be after end")
    rows = [
        r
        for r in load()
        if (external_ids is None or (r.get("external_id") or r["campaign"]) in external_ids)
        and (names is None or r["campaign"] in names)
        and (not region or r["region"].lower() == region.lower())
        and (not start or r["day"] >= start.isoformat())
        and (not end or r["day"] <= end.isoformat())
    ]
    keys = ["impressions", "clicks", "conversions", "cost", "revenue"]
    total = lambda rs: metrics({k: sum(r[k] for r in rs) for k in keys})
    group = lambda f: {v: total([r for r in rows if r[f] == v]) for v in sorted({r[f] for r in rows})}
    campaigns = group("campaign")
    alerts = []
    for ext in sorted({r.get("external_id") or r["campaign"] for r in rows}):
        ext_rows = [r for r in rows if (r.get("external_id") or r["campaign"]) == ext]
        if ext_rows:
            name = ext_rows[-1]["campaign"]
            for a in detect(ext_rows):
                alerts.append({"external_id": ext, "campaign": name, **a})
    return {
        "totals": total(rows),
        "campaigns": campaigns,
        "regions": group("region"),
        "daily": group("day"),
        "alerts": alerts,
    }


@app.get("/api/v1/dashboard", dependencies=[Depends(verify_internal_secret)])
def dashboard(start: date | None = None, end: date | None = None, region: str | None = None):
    return build(start, end, region=region)


@app.post("/api/v1/dashboard/query", dependencies=[Depends(verify_internal_secret)])
def scoped(s: Scope):
    """Used by the Java backend: only the scoped campaigns (by external_id or name)."""
    ext_set = set(s.external_ids) if s.external_ids is not None else None
    name_set = set(s.campaigns) if s.external_ids is None else None
    return build(s.start, s.end, names=name_set, external_ids=ext_set, region=s.region)


DEFAULT_DEMO_CAMPAIGNS = [
    ("DEMO Normal", "DEMO Normal", "South"),
    ("DEMO High CPC", "DEMO High CPC", "North"),
    ("DEMO Low Impressions", "DEMO Low Impressions", "West"),
    ("DEMO Falling ROAS", "DEMO Falling ROAS", "East"),
    ("DEMO High Spend", "DEMO High Spend", "South"),
]


@app.post("/api/v1/demo", dependencies=[Depends(verify_internal_secret)])
def demo(req: DemoRequest | None = None):
    """Load clearly labelled sample data with one planted problem per campaign."""
    rng, records = random.Random(7), []
    targets = (
        [(c.name, c.external_id, c.region) for c in req.campaigns]
        if req and req.campaigns
        else DEFAULT_DEMO_CAMPAIGNS
    )
    for name, ext_id, region in targets:
        for i in range(30):
            v = lambda x: x * rng.uniform(0.96, 1.04)
            r = dict(
                external_id=ext_id,
                campaign=name,
                region=region,
                day=date(2026, 11, 1) + timedelta(i),
                impressions=int(v(10000)),
                clicks=int(v(300)),
                conversions=int(v(30)),
                cost=v(3000),
                revenue=v(12000),
            )
            if i == 29:
                if "CPC" in name:
                    r["clicks"] = 150
                if "Impressions" in name:
                    r["impressions"] = 4000
                if "ROAS" in name:
                    r["revenue"] = 4000
                if "Spend" in name:
                    r["cost"] = 7500
            records.append(Record(**r))
    return _ingest_records(records)


@app.post("/api/v1/sync/google-ads", dependencies=[Depends(verify_internal_secret)])
def sync(req: SyncRequest | None = None):
    try:
        ext_id = req.external_id if req else None
        camp = req.campaign if req else "MOCK Search"
        reg = req.region if req else "South"
        mode, rows = google_ads.fetch(external_id=ext_id, campaign=camp, region=reg)
    except google_ads.AdsError as e:
        raise HTTPException(502, str(e))
    return {"mode": mode, **_ingest_records([Record(**r) for r in rows])}


def _query_alerts(
    external_ids: list[str] | None = None,
    campaign: str | None = None,
    severity: str | None = None,
    status: str | None = None,
    start: date | None = None,
    end: date | None = None,
) -> list[dict]:
    if start and end and start > end:
        raise HTTPException(400, "start must not be after end")
    if external_ids is not None and len(external_ids) == 0:
        return []
    clauses = ["1=1"]
    params: dict = {}
    if external_ids is not None:
        placeholders = ", ".join(f":ext_{i}" for i in range(len(external_ids)))
        clauses.append(f"external_id IN ({placeholders})")
        for i, val in enumerate(external_ids):
            params[f"ext_{i}"] = val
    if campaign:
        clauses.append("LOWER(campaign) LIKE :campaign")
        params["campaign"] = f"%{campaign.lower()}%"
    if severity:
        clauses.append("UPPER(severity) = :severity")
        params["severity"] = severity.upper()
    if status:
        clauses.append("UPPER(status) = :status")
        params["status"] = status.upper()
    if start:
        clauses.append("alert_date >= :start")
        params["start"] = start.isoformat()
    if end:
        clauses.append("alert_date <= :end")
        params["end"] = end.isoformat()
    sql = f"SELECT * FROM alerts WHERE {' AND '.join(clauses)} ORDER BY alert_date DESC, id DESC"
    with db.connect() as c:
        return [dict(r) for r in c.execute(text(sql), params).mappings()]


@app.get("/api/v1/alerts", dependencies=[Depends(verify_internal_secret)])
def list_alerts(
    campaign: str | None = None,
    severity: str | None = None,
    status: str | None = None,
    start: date | None = None,
    end: date | None = None,
):
    return _query_alerts(None, campaign, severity, status, start, end)


@app.post("/api/v1/alerts/query", dependencies=[Depends(verify_internal_secret)])
def query_alerts(q: AlertQuery):
    return _query_alerts(q.external_ids, q.campaign, q.severity, q.status, q.start, q.end)


def _update_alert_status(alert_id: int, target_status: str, external_ids: list[str] | None) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    with db.begin() as c:
        row = c.execute(text("SELECT * FROM alerts WHERE id = :id"), {"id": alert_id}).mappings().first()
        if not row:
            raise HTTPException(404, "Alert not found")
        if external_ids is not None and row["external_id"] not in set(external_ids):
            raise HTTPException(404, "Alert not found")
        read_at = row["read_at"] or now
        resolved_at = now if target_status == "RESOLVED" else row["resolved_at"]
        new_status = "RESOLVED" if (row["status"] == "RESOLVED" and target_status == "READ") else target_status
        c.execute(
            text("""UPDATE alerts
                    SET status = :status, updated_at = :now, read_at = :read_at, resolved_at = :resolved_at
                    WHERE id = :id"""),
            {
                "id": alert_id,
                "status": new_status,
                "now": now,
                "read_at": read_at,
                "resolved_at": resolved_at,
            },
        )
        updated = c.execute(text("SELECT * FROM alerts WHERE id = :id"), {"id": alert_id}).mappings().first()
        return dict(updated)


@app.patch("/api/v1/alerts/{alert_id}/read", dependencies=[Depends(verify_internal_secret)])
def mark_alert_read(alert_id: int, scope: AlertActionScope | None = None):
    return _update_alert_status(alert_id, "READ", scope.external_ids if scope else None)


@app.patch("/api/v1/alerts/{alert_id}/resolve", dependencies=[Depends(verify_internal_secret)])
def resolve_alert(alert_id: int, scope: AlertActionScope | None = None):
    return _update_alert_status(alert_id, "RESOLVED", scope.external_ids if scope else None)


@app.get("/api/v1/recommendations", dependencies=[Depends(verify_internal_secret)])
def list_recommendations(status: str | None = None, severity: str | None = None):
    alerts = _query_alerts(status=status, severity=severity)
    return generate_recommendations(alerts)


@app.post("/api/v1/recommendations/query", dependencies=[Depends(verify_internal_secret)])
def query_recommendations(q: AlertQuery):
    alerts = _query_alerts(q.external_ids, q.campaign, q.severity, q.status, q.start, q.end)
    return generate_recommendations(alerts)


@app.get("/api/v1/config/thresholds", dependencies=[Depends(verify_internal_secret)])
def read_thresholds():
    return get_thresholds()


@app.put("/api/v1/config/thresholds", dependencies=[Depends(verify_internal_secret)])
def write_thresholds(patch: ThresholdPatch):
    return update_thresholds(patch.model_dump())


@app.get("/api/v1/integration/status", dependencies=[Depends(verify_internal_secret)])
def integration_status():
    return {
        **google_ads.status(),
        "mongo_enabled": store.enabled(),
        "thresholds": get_thresholds(),
    }


@app.get("/api/v1/ingestions", dependencies=[Depends(verify_internal_secret)])
def ingestions(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)):
    if store.enabled():
        return store.history(limit, offset)
    with db.connect() as c:
        total = c.execute(text("SELECT COUNT(*) FROM raw_payloads")).scalar() or 0
        found = c.execute(
            text("SELECT * FROM raw_payloads ORDER BY received_at DESC LIMIT :l OFFSET :o"),
            {"l": limit, "o": offset},
        )
        items = [{"received_at": r.received_at, "records": len(json.loads(r.body))} for r in found]
        return {"items": items, "total": total, "limit": limit, "offset": offset}


@app.get("/")
def home():
    return FileResponse(Path(__file__).with_name("index.html"))
