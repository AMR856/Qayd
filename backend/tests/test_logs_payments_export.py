import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from io import BytesIO

from httpx import AsyncClient
from openpyxl import load_workbook

from app.core.security import decode_ref
from app.db.session import SessionLocal
from app.models.log import ListenerLog, LogLevel
from app.models.payment import Payment
from tests.conftest import bot_token, create_user
from tests.test_listeners import create_listener, listener_uuid


async def seed_data(listener_ref: str) -> None:
    listener_uuid = uuid.UUID(decode_ref(listener_ref))
    async with SessionLocal() as session:
        for index in range(3):
            is_usd = index == 2
            session.add(
                Payment(
                    listener_id=listener_uuid,
                    update_id=index + 1,
                    message_id=index + 1,
                    item_index=0,
                    received_at=datetime.now(UTC),
                    value=Decimal("50") if is_usd else Decimal("1000.50"),
                    currency="USD" if is_usd else "SYP",
                    kind="refund" if is_usd else "payment",
                    name="=SUM(A1:A2)" if index == 2 else f"Person {index}",
                    description="invoice",
                    month=10,
                    source="cash",
                )
            )
        session.add(
            ListenerLog(
                listener_id=listener_uuid,
                kind="message",
                level=LogLevel.INFO,
                text="Person 0 1000.50 invoice",
                update_id=1,
                message_id=1,
                parsed_count=1,
            )
        )
        await session.commit()


async def seed_extra_message_logs(listener_ref: str, message_ids: list[int]) -> None:
    listener_uuid = uuid.UUID(decode_ref(listener_ref))
    async with SessionLocal() as session:
        for message_id in message_ids:
            session.add(
                ListenerLog(
                    listener_id=listener_uuid,
                    kind="message",
                    level=LogLevel.INFO,
                    text=f"Person {message_id} invoice",
                    update_id=message_id,
                    message_id=message_id,
                    parsed_count=1,
                )
            )
        await session.commit()


async def test_logs_payments_and_export(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("E"))
    await seed_data(listener["ref"])

    logs = await client.get(f"/api/listeners/{listener['ref']}/logs")
    assert logs.status_code == 200
    assert len(logs.json()["items"]) >= 2

    payments = await client.get(f"/api/listeners/{listener['ref']}/payments")
    assert payments.status_code == 200
    body = payments.json()
    assert body["total"] == 3
    assert body["totals"] == {"SYP": 2001.0, "EGP": 0.0, "USD": 50.0}
    assert body["total_value"] == 2001.0
    assert body["total_usd"] == 50.0
    assert len(body["items"]) == 3
    currencies = {item["currency"] for item in body["items"]}
    kinds = {item["kind"] for item in body["items"]}
    assert currencies == {"SYP", "USD"}
    assert kinds == {"payment", "refund"}
    for item in body["items"]:
        assert {"id", "update_id", "message_id", "item_index"}.isdisjoint(item)

    filtered = await client.get(f"/api/listeners/{listener['ref']}/payments", params={"month": 11})
    assert filtered.json()["total"] == 0

    detail = await client.get(f"/api/listeners/{listener['ref']}")
    assert detail.json()["payment_count"] == 3
    assert detail.json()["totals"] == {"SYP": 2001.0, "EGP": 0.0, "USD": 50.0}
    assert detail.json()["total_value"] == 2001.0
    assert detail.json()["total_usd"] == 50.0
    assert detail.json()["payments_today"] == 3
    assert detail.json()["last_payment_at"] is not None

    listeners = await client.get("/api/listeners")
    row = next(item for item in listeners.json() if item["ref"] == listener["ref"])
    assert row["payments_today"] == 3
    assert row["last_payment_at"] is not None
    for item in logs.json()["items"]:
        assert item["ref"]
        assert {"id", "update_id", "message_id"}.isdisjoint(item)

    export = await client.get(f"/api/listeners/{listener['ref']}/payments/export.xlsx")
    assert export.status_code == 200
    workbook = load_workbook(BytesIO(export.content))
    sheet = workbook.active
    assert [cell.value for cell in sheet[1]] == [
        "Date",
        "Value",
        "Currency",
        "Name",
        "Description",
        "Month",
        "Source",
        "Type",
    ]
    assert sheet.max_row == 4
    names = [sheet.cell(row=row, column=4).value for row in range(2, 5)]
    assert "'=SUM(A1:A2)" in names
    assert [sheet.cell(row=row, column=3).value for row in range(2, 5)] == [
        "SYP",
        "SYP",
        "USD",
    ]


async def test_delete_log_removes_its_payments(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("G"))
    await seed_data(listener["ref"])

    logs = await client.get(f"/api/listeners/{listener['ref']}/logs", params={"kind": "message"})
    item = logs.json()["items"][0]

    deleted = await client.delete(f"/api/listeners/{listener['ref']}/logs/{item['ref']}")
    assert deleted.status_code == 204

    logs_after = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "message"}
    )
    assert logs_after.json()["items"] == []

    payments = await client.get(f"/api/listeners/{listener['ref']}/payments")
    body = payments.json()
    assert body["total"] == 2
    assert body["total_value"] == 1000.5
    assert body["total_usd"] == 50.0


async def test_bulk_delete_logs_removes_their_payments(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("H"))
    await seed_data(listener["ref"])
    await seed_extra_message_logs(listener["ref"], [2, 3])

    logs = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "message"}
    )
    items = logs.json()["items"]
    assert len(items) == 3
    refs = [items[0]["ref"], items[1]["ref"]]

    response = await client.post(
        f"/api/listeners/{listener['ref']}/logs/bulk-delete", json={"refs": refs}
    )
    assert response.status_code == 200
    assert response.json()["deleted"] == 2

    logs_after = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "message"}
    )
    assert len(logs_after.json()["items"]) == 1

    payments = await client.get(f"/api/listeners/{listener['ref']}/payments")
    assert payments.json()["total"] == 1

    events = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "event"}
    )
    texts = [item["text"] for item in events.json()["items"]]
    assert "2 messages removed from the app" in texts


async def test_clear_logs_by_kind(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("I"))
    await seed_data(listener["ref"])
    await seed_extra_message_logs(listener["ref"], [2, 3])

    events = await client.delete(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "event"}
    )
    assert events.status_code == 200
    assert events.json()["deleted"] >= 1
    events_after = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "event"}
    )
    assert events_after.json()["items"] == []
    messages_after = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "message"}
    )
    assert len(messages_after.json()["items"]) == 3

    messages = await client.delete(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "message"}
    )
    assert messages.status_code == 200
    assert messages.json()["deleted"] == 3

    payments = await client.get(f"/api/listeners/{listener['ref']}/payments")
    assert payments.json()["total"] == 0

    events_summary = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "event"}
    )
    texts = [item["text"] for item in events_summary.json()["items"]]
    assert "3 messages removed from the app" in texts


async def test_clear_all_logs(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("J"))
    await seed_data(listener["ref"])
    await seed_extra_message_logs(listener["ref"], [2, 3])

    response = await client.delete(f"/api/listeners/{listener['ref']}/logs")
    assert response.status_code == 200
    assert response.json()["deleted"] >= 3

    logs_after = await client.get(f"/api/listeners/{listener['ref']}/logs")
    assert logs_after.json()["items"] == []
    payments = await client.get(f"/api/listeners/{listener['ref']}/payments")
    assert payments.json()["total"] == 0


async def test_log_cursor_pagination(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("F"))
    await seed_data(listener["ref"])
    first = await client.get(f"/api/listeners/{listener['ref']}/logs", params={"limit": 1})
    assert first.status_code == 200
    body = first.json()
    assert len(body["items"]) == 1
    assert body["next_before"] is not None
    all_items = (
        await client.get(
            f"/api/listeners/{listener['ref']}/logs", params={"limit": 100}
        )
    ).json()["items"]
    second = await client.get(
        f"/api/listeners/{listener['ref']}/logs",
        params={"limit": 1, "before": body["next_before"]},
    )
    assert second.status_code == 200
    assert second.json()["items"][0]["ref"] == all_items[1]["ref"]


async def test_log_detail_includes_parsed_payments(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("K"))
    await seed_data(listener["ref"])

    logs = await client.get(
        f"/api/listeners/{listener['ref']}/logs", params={"kind": "message"}
    )
    item = logs.json()["items"][0]

    detail = await client.get(f"/api/listeners/{listener['ref']}/logs/{item['ref']}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["ref"] == item["ref"]
    assert "id" not in body
    assert "update_id" not in body
    assert "message_id" not in body
    assert body["text"] == item["text"]
    assert len(body["payments"]) == 1
    payment = body["payments"][0]
    assert payment["name"] == "Person 0"
    assert {"id", "message_id", "update_id", "item_index"}.isdisjoint(payment)


async def test_recent_payments_across_channels(client: AsyncClient):
    await create_user(client, "owner@example.com")
    first = await create_listener(client, bot_token("M"))
    second_response = await client.post(
        "/api/listeners",
        json={
            "label": "Second channel",
            "channel_input": "-1001234567891",
            "bot_token": bot_token("N"),
        },
    )
    assert second_response.status_code == 201, second_response.text
    second = second_response.json()

    now = datetime.now(UTC)
    async with SessionLocal() as session:
        for index, (listener, minutes_ago) in enumerate(
            [(first, 1), (second, 2), (first, 3)]
        ):
            session.add(
                Payment(
                    listener_id=listener_uuid(listener),
                    update_id=index + 1,
                    message_id=index + 1,
                    item_index=0,
                    received_at=now - timedelta(minutes=minutes_ago),
                    value=Decimal("100") + index,
                    currency="SYP",
                    kind="payment",
                    name=f"Person {index}",
                    description="invoice",
                    month=10,
                    source="cash",
                )
            )
        await session.commit()

    await create_user(client, "other@example.com")
    other = await create_listener(client, bot_token("O"))
    async with SessionLocal() as session:
        session.add(
            Payment(
                listener_id=listener_uuid(other),
                update_id=99,
                message_id=99,
                item_index=0,
                received_at=now,
                value=Decimal("999"),
                currency="SYP",
                kind="payment",
                name="Other user payment",
                description="invoice",
                month=10,
                source="cash",
            )
        )
        await session.commit()

    login = await client.post(
        "/api/auth/login",
        json={"email": "owner@example.com", "password": "strong-password"},
    )
    assert login.status_code == 200

    response = await client.get("/api/payments/recent", params={"limit": 2})
    assert response.status_code == 200
    items = response.json()["items"]
    assert [item["name"] for item in items] == ["Person 0", "Person 1"]
    assert [item["listener_ref"] for item in items] == [
        first["ref"],
        second["ref"],
    ]
    assert items[0]["listener_label"] == "Main channel"
    assert items[1]["listener_label"] == "Second channel"
    for item in items:
        assert {"id", "update_id", "message_id", "item_index"}.isdisjoint(item)
