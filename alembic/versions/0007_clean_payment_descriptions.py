import re
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007_clean_payment_descriptions"
down_revision: str | None = "0006_remove_parser_patterns"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CURRENCY_WORDS_RE = re.compile(
    r"(?<![\w])(?:"
    r"(?:ال)?لير(?:ة|ات)(?:\s*(?:ال)?(?:سورية|سوري|سوريا|سوريه))?"
    r"|ل\.?\s*س\.?"
    r"|SYP|USD|دولار|\$"
    r")(?![\w])",
    re.IGNORECASE,
)


def _clean(value: str | None) -> str | None:
    if not value:
        return value
    cleaned = CURRENCY_WORDS_RE.sub(" ", value)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" \t+،,;؛/-")
    return cleaned or None


def upgrade() -> None:
    connection = op.get_bind()
    last_id = 0
    while True:
        rows = (
            connection.execute(
                sa.text(
                    "SELECT id, description FROM payments "
                    "WHERE id > :last_id AND description IS NOT NULL "
                    "ORDER BY id LIMIT 500"
                ),
                {"last_id": last_id},
            )
            .mappings()
            .all()
        )
        if not rows:
            break
        for row in rows:
            last_id = row["id"]
            cleaned = _clean(row["description"])
            if cleaned != row["description"]:
                connection.execute(
                    sa.text("UPDATE payments SET description = :description WHERE id = :id"),
                    {"description": cleaned, "id": last_id},
                )


def downgrade() -> None:
    pass
