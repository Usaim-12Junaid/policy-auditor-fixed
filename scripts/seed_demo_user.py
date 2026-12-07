"""Seed the administrator for the local ComplianceOS demo."""

import asyncio

from sqlmodel import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.engine import AsyncSessionLocal, init_db
from app.models import User, UserRole


async def main():
    if settings.APP_ENV != "demo" or not settings.DATABASE_URL.startswith("sqlite+aiosqlite:///"):
        raise RuntimeError("Use run_demo.ps1 to seed the local demo database.")

    await init_db()
    async with AsyncSessionLocal() as db:
        email = settings.SEED_ADMIN_EMAIL
        found = await db.execute(select(User).where(User.email == email))
        if found.scalar_one_or_none() is None:
            db.add(User(
                email=email,
                hashed_password=hash_password(settings.SEED_ADMIN_PASSWORD),
                role=UserRole.ADMIN,
            ))
            await db.commit()


if __name__ == "__main__":
    asyncio.run(main())
