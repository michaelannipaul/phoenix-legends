"""
Database Configuration and Session Management Module.
=====================================================
Supports both SQLite (for zero-setup local development) and PostgreSQL (for production).
Provides:
  - SQLAlchemy Engine configured according to the database dialect.
  - SessionLocal factory for creating request-scoped transactional sessions.
  - Base declarative class for ORM models.
  - get_db FastAPI dependency yielding database sessions with automatic cleanup.
"""

from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.core.config import settings

# Determine database engine configuration:
# SQLite requires 'check_same_thread: False' to allow multi-threaded access in FastAPI's async worker threads.
# PostgreSQL utilizes connection pooling (pool_size, max_overflow, pool_pre_ping).
is_sqlite = settings.DATABASE_URL.startswith("sqlite")

engine_kwargs = {}
if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    # Production-ready PostgreSQL settings
    engine_kwargs.update({
        "pool_size": 10,
        "max_overflow": 20,
        "pool_pre_ping": True,  # Verifies connection liveness before checkout
        "pool_recycle": 300,
        "pool_timeout": 15,
    })

# Create the global SQLAlchemy Engine instance
engine = create_engine(settings.DATABASE_URL, **engine_kwargs)

# Create a customized SessionLocal class factory.
# Each web request creates a dedicated session, commits/rolls back, and closes it.
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """
    Base class for all SQLAlchemy ORM models.
    Provides metadata registry and table configuration inheritance.
    """
    pass


def get_db() -> Generator:
    """
    FastAPI Dependency that provides a database session per HTTP request.

    DATA FLOW & LIFECYCLE:
    1. A new SQLAlchemy Session is instantiated upon router handler entry.
    2. The session is yielded to the route handler / repository.
    3. If any uncaught exception occurs during route processing, rollback is triggered.
    4. In the `finally` block, the session is reliably closed, returning the connection
       back to the engine's connection pool to prevent resource starvation.
    """
    db = SessionLocal()
    try:
        yield db
    except BaseException:
        try:
            db.rollback()
        except Exception:
            pass
        raise
    finally:
        try:
            db.close()
        except Exception:
            pass
