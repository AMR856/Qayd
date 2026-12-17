"""Add user default currency preference

Revision ID: 0008_user_default_currency
Revises: 0007_clean_payment_descriptions
Create Date: 2026-12-16

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0008_user_default_currency"
down_revision: str | None = "0007_clean_payment_descriptions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "default_currency",
            sa.String(length=8),
            nullable=False,
            server_default="SYP",
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "default_currency")
