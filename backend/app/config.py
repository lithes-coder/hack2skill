"""Application configuration loaded cleanly from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for MedSupply AI."""

    app_name: str
    app_env: str
    port: int
    allowed_origins: tuple[str, ...]
    gemini_api_key: str | None
    static_dir: str

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Load settings from environment variables with safe defaults."""
    raw_origins = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080",
    )
    origins = tuple(origin.strip() for origin in raw_origins.split(",") if origin.strip())
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip() or None
    port_raw = os.getenv("PORT", "8080")
    try:
        port = max(1, min(65535, int(port_raw)))
    except ValueError:
        port = 8080

    default_static = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "static")
    )
    return Settings(
        app_name="MedSupply AI",
        app_env=os.getenv("APP_ENV", "development"),
        port=port,
        allowed_origins=origins,
        gemini_api_key=gemini_key,
        static_dir=os.getenv("STATIC_DIR", default_static),
    )
