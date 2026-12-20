"""Raw ingestion documents in MongoDB, used when MONGO_URL is set."""
import logging
import os
from fastapi import HTTPException
from pymongo import MongoClient
from pymongo.errors import PyMongoError

log = logging.getLogger("adpulse")
_client_cache: dict[str, MongoClient] = {}


def enabled() -> bool:
    return bool(os.getenv("MONGO_URL"))


def collection():
    url = os.environ["MONGO_URL"]
    client = _client_cache.get(url)
    if client is None:
        client = MongoClient(url, serverSelectionTimeoutMS=2500, connectTimeoutMS=2500)
        _client_cache[url] = client
    col = client.adpulse.ingestions
    col.create_index("received_at")
    return col


def guard(action):
    try:
        return action(collection())
    except PyMongoError as e:
        log.error("MongoDB error: %s", type(e).__name__)
        raise HTTPException(503, "MongoDB is unavailable. Check MONGO_URL.") from e


def save(received: str, rows: list[dict]):
    if enabled():
        guard(lambda c: c.insert_one({"received_at": received, "records": len(rows), "payload": rows}))


def history(limit: int, offset: int) -> dict:
    def _query(c):
        total = c.count_documents({})
        items = list(
            c.find({}, {"_id": 0, "payload": 0})
            .sort("received_at", -1)
            .skip(offset)
            .limit(limit)
        )
        return {"items": items, "total": total, "limit": limit, "offset": offset}

    return guard(_query)
