import pytest

from app.db.url import normalize_db_url


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (
            "postgres://user:pass@host:5432/dbname",
            "postgresql+asyncpg://user:pass@host:5432/dbname",
        ),
        (
            "postgresql://user:pass@host:5432/dbname?sslmode=require",
            "postgresql+asyncpg://user:pass@host:5432/dbname?sslmode=require",
        ),
        (
            "postgresql+asyncpg://user:pass@host:5432/dbname",
            "postgresql+asyncpg://user:pass@host:5432/dbname",
        ),
        (
            "sqlite+aiosqlite:///./test.db",
            "sqlite+aiosqlite:///./test.db",
        ),
    ],
)
def test_normalize_db_url(raw: str, expected: str) -> None:
    assert normalize_db_url(raw) == expected
