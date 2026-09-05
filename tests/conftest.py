import os, asyncio
import pytest

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/15")
os.environ.setdefault("REDIS_PASSWORD", "")
os.environ.setdefault("CELERY_BROKER_URL", "memory://")
os.environ.setdefault("CELERY_RESULT_BACKEND", "cache+memory://")
os.environ.setdefault("JWT_SECRET_KEY", "testsecretkey_that_is_at_least_32_chars_long_ok")
os.environ.setdefault("FERNET_ENCRYPTION_KEY", "kGJ5hR3NbX4mE8qP2vY7tL9uA1wS6dF0iO3cZ5xV8nM=")
os.environ.setdefault("POSTGRES_USER", "test")
os.environ.setdefault("POSTGRES_PASSWORD", "test")
os.environ.setdefault("POSTGRES_DB", "test")
os.environ.setdefault("SEED_ADMIN_PASSWORD", "AdminTest@123456!")
os.environ.setdefault("SEED_AUDITOR_PASSWORD", "AuditorTest@123456!")

@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()
