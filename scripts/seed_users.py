#!/usr/bin/env python3
import asyncio
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlmodel import select
from app.core.config import settings
from app.core.security import hash_password
from app.db.engine import AsyncSessionLocal, init_db
from app.models import User, UserRole

logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(message)s")
logger = logging.getLogger("seed_users")

SEED_USERS = [
    {"email": settings.SEED_ADMIN_EMAIL, "password": settings.SEED_ADMIN_PASSWORD, "role": UserRole.ADMIN},
    {"email": settings.SEED_AUDITOR_EMAIL, "password": settings.SEED_AUDITOR_PASSWORD, "role": UserRole.AUDITOR}]

async def seed():
    await init_db()
    async with AsyncSessionLocal() as db:
        for u in SEED_USERS:
            result = await db.execute(select(User).where(User.email == u["email"]))
            if result.scalar_one_or_none():
                logger.info(f"SKIP: {u['email']} already exists")
                continue
            if len(u["password"]) < 12:
                logger.error(f"Password too short for {u['email']} — update .env")
                sys.exit(1)
            db.add(User(email=u["email"], hashed_password=hash_password(u["password"]),
                        role=u["role"], is_active=True))
            logger.info(f"CREATE: {u['role'].value} -> {u['email']}")
        await db.commit()
    logger.info("Seeding complete.")

if __name__ == "__main__":
    asyncio.run(seed())
