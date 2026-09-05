from __future__ import annotations
import json
from typing import Any, AsyncGenerator, Dict
import redis.asyncio as aioredis
from app.core.config import settings

def _get_client() -> aioredis.Redis:
    return aioredis.from_url(
        settings.REDIS_URL, encoding="utf-8",
        decode_responses=True, socket_connect_timeout=5)

class RedisAuditPublisher:
    def __init__(self) -> None:
        self._client = _get_client()

    async def publish_event(self, audit_run_id: str, event: Dict[str, Any]) -> None:
        await self._client.publish(f"audit:{audit_run_id}", json.dumps(event))

    async def close(self) -> None:
        await self._client.aclose()

class RedisAuditSubscriber:
    def __init__(self, audit_run_id: str) -> None:
        self._run_id = audit_run_id
        self._client = _get_client()
        self._pubsub = None

    async def __aenter__(self):
        self._pubsub = self._client.pubsub()
        await self._pubsub.subscribe(f"audit:{self._run_id}")
        return self

    async def __aexit__(self, *_):
        if self._pubsub:
            await self._pubsub.unsubscribe()
            await self._pubsub.aclose()
        await self._client.aclose()

    async def listen(self) -> AsyncGenerator[Dict[str, Any], None]:
        async for message in self._pubsub.listen():
            if message["type"] != "message":
                continue
            try:
                event = json.loads(message["data"])
            except (json.JSONDecodeError, TypeError):
                continue
            yield event
            if event.get("event_type") in ("audit_completed", "audit_fatal_error"):
                break

def publish_event_sync(audit_run_id: str, event: Dict[str, Any]) -> None:
    import redis as sync_redis
    client = sync_redis.from_url(settings.REDIS_URL, encoding="utf-8", decode_responses=True)
    try:
        client.publish(f"audit:{audit_run_id}", json.dumps(event))
    finally:
        client.close()
