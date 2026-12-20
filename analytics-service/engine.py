"""Explainable anomaly detection: latest day vs. the previous N days."""
import os
from statistics import mean, stdev

DEFAULT_ADVICE = {
    "cost": "Check budgets and bid changes; verify no runaway daily spend.",
    "impressions": "Check campaign eligibility, ad approvals, and audience targeting.",
    "cpc": "Review keyword bids, match types, and auction competition.",
    "cpa": "Review conversion tracking, landing page speed, and audience quality.",
    "roas": "Review spend allocation, product margins, and campaign effectiveness.",
}

DIRECTIONS = {
    "cost": 1,
    "impressions": -1,
    "cpc": 1,
    "cpa": 1,
    "roas": -1,
}


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return float(raw)


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return int(raw)


_thresholds: dict = {
    "cost": _env_float("ANOMALY_COST_PCT", 40.0),
    "impressions": _env_float("ANOMALY_IMPRESSIONS_PCT", 30.0),
    "cpc": _env_float("ANOMALY_CPC_PCT", 30.0),
    "cpa": _env_float("ANOMALY_CPA_PCT", 30.0),
    "roas": _env_float("ANOMALY_ROAS_PCT", 25.0),
    "z_score": _env_float("ANOMALY_Z_SCORE", 2.0),
    "lookback_days": _env_int("ANOMALY_LOOKBACK_DAYS", 14),
    "min_history_days": _env_int("ANOMALY_MIN_HISTORY_DAYS", 7),
}


def get_thresholds() -> dict:
    return dict(_thresholds)


def update_thresholds(patch: dict) -> dict:
    for key in ("cost", "impressions", "cpc", "cpa", "roas", "z_score"):
        if key in patch and patch[key] is not None:
            _thresholds[key] = float(patch[key])
    for key in ("lookback_days", "min_history_days"):
        if key in patch and patch[key] is not None:
            _thresholds[key] = int(patch[key])
    return get_thresholds()


def div(a, b):
    return a / b if b else None


def metrics(r):
    return {
        **r,
        "ctr": div(r["clicks"] * 100, r["impressions"]),
        "cpc": div(r["cost"], r["clicks"]),
        "cpa": div(r["cost"], r["conversions"]),
        "roas": div(r["revenue"], r["cost"]),
    }


def detect(rows, thresholds: dict | None = None):
    """rows: one campaign's daily records, oldest first."""
    cfg = thresholds or _thresholds
    min_hist = int(cfg.get("min_history_days", 7))
    lookback = int(cfg.get("lookback_days", 14))
    z_limit = float(cfg.get("z_score", 2.0))

    if len(rows) < min_hist + 1:
        return []
    *history, latest = [metrics(r) for r in rows[-(lookback + 1):]]
    alerts = []
    for name, direction in DIRECTIONS.items():
        limit = float(cfg[name])
        advice = DEFAULT_ADVICE[name]
        base = [h[name] for h in history if h[name] is not None]
        value = latest[name]
        if value is None or len(base) < min_hist or not mean(base):
            continue
        avg, sd = mean(base), stdev(base)
        change = (value - avg) / avg * 100
        z = (value - avg) / sd if sd else None
        # Must be large in percentage AND unusual for this campaign
        if change * direction < limit or (z is not None and z * direction < z_limit):
            continue
        ratio = abs(change) / limit
        severity = "CRITICAL" if ratio >= 2.5 else "HIGH" if ratio >= 1.7 else "MEDIUM"
        alerts.append({
            "metric": name,
            "observed": round(value, 2),
            "expected": round(avg, 2),
            "change_pct": round(change, 1),
            "severity": severity,
            "date": latest["day"],
            "action": advice,
            "reason": f"{name} changed {change:+.0f}% vs {len(base)}-day average",
        })
    return alerts


def generate_recommendations(alerts: list[dict]) -> list[dict]:
    """Convert detected/stored alerts into prioritized actionable recommendations."""
    order = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2}
    recs = []
    for a in alerts:
        recs.append({
            "id": a.get("id"),
            "external_id": a.get("external_id", a.get("campaign")),
            "campaign": a["campaign"],
            "metric": a["metric"],
            "severity": a["severity"],
            "date": a.get("alert_date") or a.get("date"),
            "observed": a["observed"],
            "expected": a["expected"],
            "reason": a["reason"],
            "action": a["action"],
            "status": a.get("status", "NEW"),
        })
    recs.sort(key=lambda r: (order.get(r["severity"], 9), r.get("date") or ""), reverse=False)
    return recs
