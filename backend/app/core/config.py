import os
from typing import List, Optional, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_backend_env = os.path.join(_backend_dir, ".env")
_root_env = os.path.join(os.path.dirname(_backend_dir), ".env")


class Settings(BaseSettings):
    """
    Application Settings and Environment Configuration.
    Loaded automatically from environment variables or .env file.
    """
    PROJECT_NAME: str = "PHOENIX LEGENDS Esports API"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"

    # Database Configuration:
    # Defaults to local SQLite in workspace root for reliable single-source-of-truth.
    # Set DATABASE_URL to 'postgresql+psycopg2://user:password@localhost:5432/phoenix_legends' for production.
    DATABASE_URL: str = f"sqlite:///{os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))), 'phoenix_legends.db').replace(chr(92), '/')}"

    # JWT Authentication Configuration
    SECRET_KEY: str = "PHOENIX_LEGENDS_SUPER_SECRET_KEY_CHANGE_IN_PRODUCTION_2026_FC_PES"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Boss Admin Identification
    BOSS_ADMIN_EMAIL: str = "aniruddhap626@gmail.com"

    # Admin and Executive Staff Secret Registration Keys (loaded securely from .env or os.getenv)
    ADMIN_SECRET_KEY: str = "admin@phoenix_legends"
    EXEC_SECRET_KEY: str = "phoenix@legends_executives"

    # Gemini Generative AI Configuration
    GEMINI_API_KEY: Optional[str] = None

    # SMTP Email Configuration (Gmail TLS Port 587)
    SMTP_EMAIL: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    SMTP_SERVER: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_TLS: bool = True
    EMAILS_FROM_NAME: str = "Phoenix Legends"

    BACKEND_CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ]

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def resolve_database_url(cls, v: Optional[str]) -> str:
        root_db = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
            "phoenix_legends.db",
        ).replace("\\", "/")
        if not v or v.strip() in ("sqlite:///./phoenix_legends.db", "sqlite:///phoenix_legends.db"):
            return f"sqlite:///{root_db}"
        return v

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, (list, str)):
            return v
        raise ValueError(v)

    model_config = SettingsConfigDict(
        env_file=(_root_env, _backend_env, ".env", "backend/.env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()
