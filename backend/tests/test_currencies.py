from datetime import UTC, datetime
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.listener import BotListener
from app.models.payment import Payment
from app.services.ai_parser import AIParser
from app.services.currencies import (
    SUPPORTED_CURRENCY_CODES,
    currency_from_text,
    get_currency,
    normalize_currency_code,
)
from app.services.parser import MessageParser
from app.services.poller import PollerManager, Runtime
from app.services.whatsapp import process_whatsapp_export
from tests.conftest import bot_token, create_user
from tests.test_listeners import create_listener, listener_uuid
from tests.test_poller import DummyAIParser, DummyClient, make_listener, update


def test_currency_registry_and_detection():
    assert SUPPORTED_CURRENCY_CODES == ("SYP", "EGP", "USD")
    assert normalize_currency_code(" egp ") == "EGP"
    assert normalize_currency_code("GBP") is None
    assert get_currency("USD").symbol == "$"

    assert currency_from_text("جنيه") == "EGP"
    assert currency_from_text("ليرة سوري") == "SYP"
    assert currency_from_text("دولار") == "USD"
    assert currency_from_text("لا توجد عملة", default="EGP") == "EGP"
    assert currency_from_text("unknown", default="USD") == "USD"


def test_parser_uses_default_currency_and_generic_markers():
    parser = MessageParser(default_currency="EGP")
    payments = parser.parse("علي 500 فاتورة شهر 10")
    assert len(payments) == 1
    assert payments[0].currency == "EGP"
    assert payments[0].description == "فاتورة"

    parser.set_default_currency("GBP")
    assert parser.default_currency == "EGP"
    parser.set_default_currency("USD")
    assert parser.parse("محمد 300 فاتورة شهر 10")[0].currency == "USD"

    explicit = parser.parse("سارة 700 جنيه فاتورة شهر 10")
    assert len(explicit) == 1
    assert explicit[0].currency == "EGP"
    assert explicit[0].description == "فاتورة"


def test_parser_extracts_symbols_codes_and_multipliers():
    cases = [
        ("علي 500 جنيه فاتورة شهر 10", 500, "EGP"),
        ("علي 500 ج.م فاتورة شهر 10", 500, "EGP"),
        ("علي 500 EGP فاتورة شهر 10", 500, "EGP"),
        ("علي 500 ليرة سوري فاتورة شهر 10", 500, "SYP"),
        ("علي 500 ل.س فاتورة شهر 10", 500, "SYP"),
        ("علي 500 دولار فاتورة شهر 10", 500, "USD"),
        ("علي $500 فاتورة شهر 10", 500, "USD"),
        ("علي 500 $ فاتورة شهر 10", 500, "USD"),
        ("علي 40 ألف جنيه فاتورة شهر 10", 40000, "EGP"),
        ("علي 40 الف دولار فاتورة شهر 10", 40000, "USD"),
    ]
    for message, value, currency in cases:
        payments = MessageParser().parse(message)
        assert len(payments) == 1, message
        assert payments[0].value == value, message
        assert payments[0].currency == currency, message
        assert payments[0].name == "علي", message
        assert payments[0].description == "فاتورة", message


def test_parser_extracts_multiple_currencies_and_generic_refunds():
    payments = MessageParser().parse("علي 100 دولار + 50 جنيه فاتورة شهر 10")
    assert [(payment.value, payment.currency) for payment in payments] == [
        (100, "USD"),
        (50, "EGP"),
    ]
    assert all(payment.name == "علي" for payment in payments)
    assert all(payment.description == "فاتورة" for payment in payments)

    refunds = MessageParser(default_currency="SYP").parse(
        "علي 20 دولار فاتورة شهر 10\nعلي ترجيع 50 جنيه فاتورة شهر 10"
    )
    assert len(refunds) == 2
    refund = next(payment for payment in refunds if payment.kind == "refund")
    assert refund.value == -50
    assert refund.currency == "EGP"
    assert refund.name == "علي"
    assert refund.description == "فاتورة"


async def test_currencies_api_and_listener_currency_settings(client: AsyncClient):
    user = await create_user(client)
    assert "default_currency" not in user

    listing = await client.get("/api/currencies")
    assert listing.status_code == 200
    body = listing.json()
    assert [currency["code"] for currency in body["currencies"]] == [
        "SYP",
        "EGP",
        "USD",
    ]
    assert body["default_currency"] == "SYP"
    assert body["currencies"][0] == {
        "code": "SYP",
        "name_en": "Syrian Pound",
        "name_ar": "الليرة السورية",
        "symbol": "ل.س",
    }
    assert body["currencies"][1]["symbol"] == "ج.م"
    assert body["currencies"][2]["symbol"] == "$"

    default_listener = await create_listener(client, bot_token("A"))
    assert default_listener["default_currency"] == "SYP"
    assert default_listener["accepted_currencies"] == ["SYP", "EGP", "USD"]

    created = await client.post(
        "/api/listeners",
        json={
            "label": "Egypt channel",
            "channel_input": "-1001234567891",
            "bot_token": bot_token("B"),
            "default_currency": "egp",
            "accepted_currencies": ["usd", "egp"],
        },
    )
    assert created.status_code == 201, created.text
    listener = created.json()
    assert listener["default_currency"] == "EGP"
    assert listener["accepted_currencies"] == ["EGP", "USD"]

    patched = await client.patch(
        f"/api/listeners/{listener['ref']}",
        json={"default_currency": "usd", "accepted_currencies": ["syp", "usd"]},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["default_currency"] == "USD"
    assert patched.json()["accepted_currencies"] == ["SYP", "USD"]

    detail = await client.get(f"/api/listeners/{listener['ref']}")
    assert detail.json()["default_currency"] == "USD"
    assert detail.json()["accepted_currencies"] == ["SYP", "USD"]
    listed = await client.get("/api/listeners")
    row = next(item for item in listed.json() if item["ref"] == listener["ref"])
    assert row["default_currency"] == "USD"
    assert row["accepted_currencies"] == ["SYP", "USD"]

    invalid_create = [
        {"channel_input": "-1001", "bot_token": bot_token("C"), "default_currency": "GBP"},
        {
            "channel_input": "-1002",
            "bot_token": bot_token("D"),
            "accepted_currencies": ["GBP"],
        },
        {
            "channel_input": "-1003",
            "bot_token": bot_token("E"),
            "accepted_currencies": [],
        },
        {
            "channel_input": "-1004",
            "bot_token": bot_token("F"),
            "default_currency": "EGP",
            "accepted_currencies": ["USD"],
        },
    ]
    for payload in invalid_create:
        response = await client.post("/api/listeners", json=payload)
        assert response.status_code == 422, response.text

    invalid_patches = [
        {"default_currency": "GBP"},
        {"accepted_currencies": ["GBP"]},
        {"accepted_currencies": []},
        {"accepted_currencies": ["EGP"]},
        {"default_currency": "EGP", "accepted_currencies": ["SYP"]},
    ]
    for payload in invalid_patches:
        response = await client.patch(
            f"/api/listeners/{listener['ref']}", json=payload
        )
        assert response.status_code == 422, response.text

    async with SessionLocal() as session:
        stored = await session.get(BotListener, listener_uuid(listener))
        assert stored is not None
        stored.status = "running"
        await session.commit()

    running_patch = await client.patch(
        f"/api/listeners/{listener['ref']}",
        json={"default_currency": "SYP", "accepted_currencies": ["EGP", "SYP"]},
    )
    assert running_patch.status_code == 200, running_patch.text
    assert running_patch.json()["default_currency"] == "SYP"
    assert running_patch.json()["accepted_currencies"] == ["SYP", "EGP"]

    blocked = await client.patch(
        f"/api/listeners/{listener['ref']}", json={"label": "Renamed"}
    )
    assert blocked.status_code == 409


async def test_whatsapp_parse_uses_listener_currencies(client: AsyncClient):
    await create_user(client)
    created = await client.post(
        "/api/listeners",
        json={
            "channel_input": "-1001234567890",
            "bot_token": bot_token("A"),
            "default_currency": "EGP",
            "accepted_currencies": ["EGP", "USD"],
        },
    )
    assert created.status_code == 201, created.text
    listener_id = created.json()["ref"]

    text = (
        "17/11/2026, 9:05 PM - Ahmed: 550 علي فاتورة نجارة\n"
        "17/11/2026, 9:06 PM - Sara: عمرو 20 دولار فاتورة\n"
        "17/11/2026, 9:07 PM - Sara: سامي 30 ليرة فاتورة\n"
    )
    parsed = await client.post(
        "/api/whatsapp/parse",
        data={"date_order": "dmy", "listener_id": listener_id},
        files={"file": ("chat.txt", text.encode("utf-8"), "text/plain")},
    )
    assert parsed.status_code == 200, parsed.text
    body = parsed.json()
    assert [row["currency"] for row in body["rows"]] == ["EGP", "USD"]
    assert body["totals"] == {"SYP": 0.0, "EGP": 550.0, "USD": 20.0}
    assert body["total_syp"] == 0.0
    assert body["total_usd"] == 20.0
    assert body["unmatched_messages"] == 1

    no_channel = await client.post(
        "/api/whatsapp/parse",
        data={"date_order": "dmy"},
        files={"file": ("chat.txt", text.encode("utf-8"), "text/plain")},
    )
    assert no_channel.status_code == 200, no_channel.text
    no_channel_body = no_channel.json()
    assert [row["currency"] for row in no_channel_body["rows"]] == [
        "SYP",
        "USD",
        "SYP",
    ]


async def test_whatsapp_parse_rejects_other_users_listener(client: AsyncClient):
    await create_user(client)
    created = await client.post(
        "/api/listeners",
        json={"channel_input": "-1001234567890", "bot_token": bot_token("A")},
    )
    listener_id = created.json()["ref"]

    await create_user(client)
    response = await client.post(
        "/api/whatsapp/parse",
        data={"date_order": "dmy", "listener_id": listener_id},
        files={"file": ("chat.txt", b"", "text/plain")},
    )
    assert response.status_code == 404


async def test_whatsapp_processing_uses_channel_currency_settings():
    text = (
        "[17/11/2026, 9:05:00 PM] Ahmed: 550 علي فاتورة نجارة\n"
        "[17/11/2026, 9:06:00 PM] Sara: سامي 30 ليرة فاتورة\n"
    )
    result = await process_whatsapp_export(
        text,
        date_order="dmy",
        default_currency="EGP",
        accepted_currencies=["EGP", "USD"],
    )
    assert [row["currency"] for row in result.rows] == ["EGP"]
    assert result.rows[0]["value"] == 550
    assert result.totals == {"SYP": 0.0, "EGP": 550.0, "USD": 0.0}


async def test_ai_parse_many_respects_default_and_explicit_currencies():
    import json

    import httpx

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        messages = json.loads(payload["messages"][1]["content"])["messages"]
        assert [item["default_currency"] for item in messages] == [
            "EGP",
            "USD",
            "USD",
        ]
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "results": [
                                        {
                                            "index": 0,
                                            "payments": [
                                                {
                                                    "value": 100,
                                                    "name": "A",
                                                    "currency": "",
                                                    "kind": "payment",
                                                }
                                            ],
                                        },
                                        {
                                            "index": 1,
                                            "payments": [
                                                {
                                                    "value": 200,
                                                    "name": "B",
                                                    "currency": "غير معروف",
                                                    "kind": "payment",
                                                }
                                            ],
                                        },
                                        {
                                            "index": 2,
                                            "payments": [
                                                {
                                                    "value": 300,
                                                    "name": "C",
                                                    "currency": "جنيه",
                                                    "kind": "payment",
                                                }
                                            ],
                                        },
                                    ]
                                },
                                ensure_ascii=False,
                            )
                        }
                    }
                ]
            },
        )

    parser = AIParser(
        api_key="test-key",
        model="test/model",
        base_url="https://openrouter.test/api/v1",
        transport=httpx.MockTransport(handler),
    )
    results = await parser.parse_many(
        ["one", "two", "three"],
        [10, 11, 12],
        default_currencies=["EGP", "USD", "USD"],
    )
    assert [payments[0].currency for payments in results] == ["EGP", "USD", "EGP"]


async def set_listener_currencies(
    listener_id,
    default_currency: str,
    accepted_currencies: list[str],
) -> None:
    async with SessionLocal() as session:
        listener = await session.get(BotListener, listener_id)
        assert listener is not None
        listener.default_currency = default_currency
        listener.accepted_currencies = accepted_currencies
        await session.commit()


async def test_poller_refreshes_listener_currencies_and_respects_accepted():
    listener_id = await make_listener()
    await set_listener_currencies(listener_id, "EGP", ["EGP", "USD"])
    manager = PollerManager(SessionLocal)
    ai = DummyAIParser([])
    runtime = Runtime(
        listener_id=listener_id,
        token="token",
        resolved_chat_id=-1001234567890,
        client=DummyClient(),
        parser=MessageParser(default_currency="SYP"),
        last_update_id=None,
        ai_parser=ai,
    )

    await manager._process_update(runtime, update(1, "علي 500 فاتورة شهر 10"))
    await set_listener_currencies(listener_id, "USD", ["EGP", "USD"])
    await manager._process_update(runtime, update(2, "محمد 600 فاتورة شهر 10"))
    await manager._process_update(runtime, update(3, "سارة 700 ليرة فاتورة شهر 10"))
    await manager._process_update(runtime, update(4, "سمير جدد اشتراكه الشهري"))

    async with SessionLocal() as session:
        payments = list(
            (
                await session.scalars(
                    select(Payment)
                    .where(Payment.listener_id == listener_id)
                    .order_by(Payment.message_id)
                )
            ).all()
        )
    rows = [
        (payment.name, payment.currency, float(payment.value))
        for payment in payments
    ]
    assert rows == [
        ("علي", "EGP", 500.0),
        ("محمد", "USD", 600.0),
    ]
    assert ai.calls == 2
    assert ai.default_currencies == ["USD", "USD"]


async def test_listener_and_payment_totals_include_all_currencies(
    client: AsyncClient,
):
    await create_user(client)
    listener = await create_listener(client, bot_token("Z"))
    now = datetime.now(UTC)
    async with SessionLocal() as session:
        for index, (code, value) in enumerate(
            [("SYP", Decimal("100.5")), ("EGP", Decimal("200")), ("USD", Decimal("50"))]
        ):
            session.add(
                Payment(
                    listener_id=listener_uuid(listener),
                    update_id=index + 1,
                    message_id=index + 1,
                    item_index=0,
                    received_at=now,
                    value=value,
                    currency=code,
                    kind="payment",
                    name=f"Person {index}",
                    description="invoice",
                    month=10,
                    source="cash",
                )
            )
        await session.commit()

    expected = {"SYP": 100.5, "EGP": 200.0, "USD": 50.0}
    payments = await client.get(f"/api/listeners/{listener['ref']}/payments")
    assert payments.status_code == 200
    body = payments.json()
    assert body["totals"] == expected
    assert body["total_value"] == 100.5
    assert body["total_usd"] == 50.0

    detail = await client.get(f"/api/listeners/{listener['ref']}")
    assert detail.json()["totals"] == expected
    assert detail.json()["total_value"] == 100.5
    assert detail.json()["total_usd"] == 50.0

    listing = await client.get("/api/listeners")
    row = next(item for item in listing.json() if item["ref"] == listener["ref"])
    assert row["totals"] == expected
