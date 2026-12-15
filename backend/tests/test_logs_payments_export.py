from datetime import UTC, datetime
from decimal import Decimal
from io import BytesIO

from httpx import AsyncClient
from openpyxl import load_workbook

from app.db.session import SessionLocal
from app.models.log import ListenerLog, LogLevel
from app.models.payment import Payment
from tests.conftest import bot_token, create_user
from tests.test_listeners import create_listener


async def seed_data(listener_id: str) -> None:
    import uuid

    listener_uuid = uuid.UUID(listener_id)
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


async def seed_extra_message_logs(listener_id: str, message_ids: list[int]) -> None:
    import uuid

    listener_uuid = uuid.UUID(listener_id)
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
    await seed_data(listener["id"])

    logs = await client.get(f"/api/listeners/{listener['id']}/logs")
    assert logs.status_code == 200
    assert len(logs.json()["items"]) >= 2

    payments = await client.get(f"/api/listeners/{listener['id']}/payments")
    assert payments.status_code == 200
    body = payments.json()
    assert body["total"] == 3
    assert body["total_value"] == 2001.0
    assert body["total_usd"] == 50.0
    assert len(body["items"]) == 3
    currencies = {item["currency"] for item in body["items"]}
    kinds = {item["kind"] for item in body["items"]}
    assert currencies == {"SYP", "USD"}
    assert kinds == {"payment", "refund"}

    filtered = await client.get(f"/api/listeners/{listener['id']}/payments", params={"month": 11})
    assert filtered.json()["total"] == 0

    detail = await client.get(f"/api/listeners/{listener['id']}")
    assert detail.json()["payment_count"] == 3
    assert detail.json()["total_value"] == 2001.0
    assert detail.json()["total_usd"] == 50.0
    assert detail.json()["payments_today"] == 3
    assert detail.json()["last_payment_at"] is not None

    listeners = await client.get("/api/listeners")
    row = next(item for item in listeners.json() if item["id"] == listener["id"])
    assert row["payments_today"] == 3
    assert row["last_payment_at"] is not None

    export = await client.get(f"/api/listeners/{listener['id']}/payments/export.xlsx")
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
    await seed_data(listener["id"])

    logs = await client.get(f"/api/listeners/{listener['id']}/logs", params={"kind": "message"})
    item = logs.json()["items"][0]

    deleted = await client.delete(f"/api/listeners/{listener['id']}/logs/{item['id']}")
    assert deleted.status_code == 204

    logs_after = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "message"}
    )
    assert logs_after.json()["items"] == []

    payments = await client.get(f"/api/listeners/{listener['id']}/payments")
    body = payments.json()
    assert body["total"] == 2
    assert body["total_value"] == 1000.5
    assert body["total_usd"] == 50.0


async def test_bulk_delete_logs_removes_their_payments(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("H"))
    await seed_data(listener["id"])
    await seed_extra_message_logs(listener["id"], [2, 3])

    logs = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "message"}
    )
    items = logs.json()["items"]
    assert len(items) == 3
    ids = [items[0]["id"], items[1]["id"]]

    response = await client.post(
        f"/api/listeners/{listener['id']}/logs/bulk-delete", json={"ids": ids}
    )
    assert response.status_code == 200
    assert response.json()["deleted"] == 2

    logs_after = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "message"}
    )
    assert len(logs_after.json()["items"]) == 1

    payments = await client.get(f"/api/listeners/{listener['id']}/payments")
    assert payments.json()["total"] == 1

    events = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "event"}
    )
    texts = [item["text"] for item in events.json()["items"]]
    assert "2 messages removed from the app" in texts


async def test_clear_logs_by_kind(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("I"))
    await seed_data(listener["id"])
    await seed_extra_message_logs(listener["id"], [2, 3])

    events = await client.delete(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "event"}
    )
    assert events.status_code == 200
    assert events.json()["deleted"] >= 1
    events_after = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "event"}
    )
    assert events_after.json()["items"] == []
    messages_after = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "message"}
    )
    assert len(messages_after.json()["items"]) == 3

    messages = await client.delete(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "message"}
    )
    assert messages.status_code == 200
    assert messages.json()["deleted"] == 3

    payments = await client.get(f"/api/listeners/{listener['id']}/payments")
    assert payments.json()["total"] == 0

    events_summary = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "event"}
    )
    texts = [item["text"] for item in events_summary.json()["items"]]
    assert "3 messages removed from the app" in texts


async def test_clear_all_logs(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("J"))
    await seed_data(listener["id"])
    await seed_extra_message_logs(listener["id"], [2, 3])

    response = await client.delete(f"/api/listeners/{listener['id']}/logs")
    assert response.status_code == 200
    assert response.json()["deleted"] >= 3

    logs_after = await client.get(f"/api/listeners/{listener['id']}/logs")
    assert logs_after.json()["items"] == []
    payments = await client.get(f"/api/listeners/{listener['id']}/payments")
    assert payments.json()["total"] == 0


async def test_log_cursor_pagination(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("F"))
    await seed_data(listener["id"])
    first = await client.get(f"/api/listeners/{listener['id']}/logs", params={"limit": 1})
    assert first.status_code == 200
    body = first.json()
    assert len(body["items"]) == 1
    assert body["next_before_id"] is not None
    second = await client.get(
        f"/api/listeners/{listener['id']}/logs",
        params={"limit": 1, "before_id": body["next_before_id"]},
    )
    assert second.json()["items"][0]["id"] < body["items"][0]["id"]


async def test_log_detail_includes_parsed_payments(client: AsyncClient):
    await create_user(client)
    listener = await create_listener(client, bot_token("K"))
    await seed_data(listener["id"])

    logs = await client.get(
        f"/api/listeners/{listener['id']}/logs", params={"kind": "message"}
    )
    item = logs.json()["items"][0]

    detail = await client.get(f"/api/listeners/{listener['id']}/logs/{item['id']}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["id"] == item["id"]
    assert body["text"] == item["text"]
    assert len(body["payments"]) == 1
    assert body["payments"][0]["message_id"] == 1
    assert body["payments"][0]["update_id"] == 1
    assert body["payments"][0]["item_index"] == 0
