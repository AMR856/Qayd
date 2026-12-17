"""Move currency configuration from users to listeners

Revision ID: 0009_listener_currencies
Revises: 0008_user_default_currency
Create Date: 2026-12-17

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0009_listener_currencies"
down_revision: str | None = "0008_user_default_currency"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SUPPORTED_CURRENCIES = ("SYP", "EGP", "USD")


def upgrade() -> None:
    op.add_column(
        "listeners",
        sa.Column(
            "default_currency",
            sa.String(length=8),
            nullable=False,
            server_default="SYP",
        ),
    )
    op.add_column(
        "listeners",
        sa.Column(
            "accepted_currencies",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'[\"SYP\",\"EGP\",\"USD\"]'"),
        ),
    )

    bind = op.get_bind()
    listeners = sa.table(
        "listeners",
        sa.column("id"),
        sa.column("user_id"),
        sa.column("default_currency", sa.String(length=8)),
    )
    users = sa.table(
        "users",
        sa.column("id"),
        sa.column("default_currency", sa.String(length=8)),
    )
    rows = bind.execute(
        sa.select(listeners.c.id, users.c.default_currency).select_from(
            listeners.join(users, listeners.c.user_id == users.c.id)
        )
    ).fetchall()
    for listener_id, user_currency in rows:
        currency = str(user_currency or "SYP").strip().upper()
        if currency not in SUPPORTED_CURRENCIES:
            currency = "SYP"
        bind.execute(
            listeners.update()
            .where(listeners.c.id == listener_id)
            .values(default_currency=currency)
        )

    op.drop_column("users", "default_currency")


def downgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "default_currency",
            sa.String(length=8),
            nullable=False,
            server_default="SYP",
        ),
    )

    bind = op.get_bind()
    listeners = sa.table(
        "listeners",
        sa.column("id"),
        sa.column("user_id"),
        sa.column("default_currency", sa.String(length=8)),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    users = sa.table(
        "users",
        sa.column("id"),
        sa.column("default_currency", sa.String(length=8)),
    )
    rows = bind.execute(
        sa.select(
            listeners.c.id, listeners.c.user_id, listeners.c.default_currency
        ).order_by(listeners.c.created_at.desc())
    ).fetchall()
    seen_users: set[object] = set()
    for _, user_id, currency in rows:
        if user_id in seen_users:
            continue
        seen_users.add(user_id)
        bind.execute(
            users.update()
            .where(users.c.id == user_id)
            .values(default_currency=currency or "SYP")
        )

    op.drop_column("listeners", "accepted_currencies")
    op.drop_column("listeners", "default_currency")
