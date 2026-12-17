def normalize_db_url(url: str) -> str:
    """Convert managed-Postgres URL schemes to the asyncpg SQLAlchemy dialect."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+asyncpg://" + url[len(prefix) :]
    return url
