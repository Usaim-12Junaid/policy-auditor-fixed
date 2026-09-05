from functools import lru_cache
from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8",
        case_sensitive=False, extra="ignore")

    APP_ENV: str = "development"
    APP_HOST: str = "0.0.0.0"
    APP_PORT: int = 8000

    DATABASE_URL: str
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str
    POSTGRES_DB: str

    REDIS_URL: str
    REDIS_PASSWORD: str

    CELERY_BROKER_URL: str
    CELERY_RESULT_BACKEND: str

    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    FERNET_ENCRYPTION_KEY: str

    CORS_ORIGINS: List[str] = ["http://localhost:3000"]

    SEED_ADMIN_EMAIL: str = "admin@auditor.local"
    SEED_ADMIN_PASSWORD: str
    SEED_AUDITOR_EMAIL: str = "auditor@auditor.local"
    SEED_AUDITOR_PASSWORD: str

    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def jwt_key_must_be_long(cls, v: str) -> str:
        if len(v) < 32:
            raise ValueError("JWT_SECRET_KEY must be at least 32 characters")
        return v

@lru_cache
def get_settings():
    return Settings()

settings = get_settings()
