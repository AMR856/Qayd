import json

import httpx
import pytest

from app.core.config import Settings
from app.services.ai_parser import AIParseError, AIParser


def make_settings(**overrides) -> Settings:
    values = {
        "openrouter_api_key": "test-key",
        "openrouter_model": "test/model",
        "openrouter_base_url": "https://openrouter.test/api/v1",
        "openrouter_timeout_seconds": 5,
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


async def test_parse_normalizes_ai_payments():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["Authorization"] == "Bearer test-key"
        payload = json.loads(request.content)
        assert payload["model"] == "test/model"
        assert payload["response_format"] == {"type": "json_object"}
        content = (
            "```json\n"
            + json.dumps(
                {
                    "results": [
                        {
                            "index": 0,
                            "payments": [
                                {
                                    "value": "1,500",
                                    "name": "أحمد",
                                    "description": "فاتورة",
                                    "month": None,
                                    "source": "شام كاش",
                                    "currency": "syp",
                                    "kind": "payment",
                                },
                                {
                                    "value": 50,
                                    "name": "أحمد",
                                    "description": "ترجيع",
                                    "month": 11,
                                    "currency": "USD",
                                    "kind": "refund",
                                },
                                {"value": 0, "name": "Ignored"},
                            ],
                        }
                    ]
                },
                ensure_ascii=False,
            )
            + "\n```"
        )
        return httpx.Response(
            200, json={"choices": [{"message": {"content": content}}]}
        )

    parser = AIParser(make_settings(), transport=httpx.MockTransport(handler))
    payments = await parser.parse("أحمد دفع 1500", default_month=10)

    assert len(payments) == 2
    assert payments[0].value == 1500
    assert payments[0].name == "أحمد"
    assert payments[0].month == 10
    assert payments[0].currency == "SYP"
    assert payments[1].value == -50
    assert payments[1].kind == "refund"
    assert payments[1].currency == "USD"
    assert payments[1].month == 11


async def test_currency_words_are_removed_from_description():
    def handler(request: httpx.Request) -> httpx.Response:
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
                                                    "value": 300,
                                                    "name": "علاء لطيفة",
                                                    "description": "ليرة سوري تسديد + باقات",
                                                    "month": 4,
                                                    "source": "كاش",
                                                    "currency": "SYP",
                                                    "kind": "payment",
                                                }
                                            ],
                                        }
                                    ]
                                },
                                ensure_ascii=False,
                            )
                        }
                    }
                ]
            },
        )

    parser = AIParser(make_settings(), transport=httpx.MockTransport(handler))
    payments = await parser.parse("علاء لطيفة ليرة سوري تسديد + باقات 300", default_month=4)

    assert len(payments) == 1
    assert payments[0].description == "تسديد + باقات"


async def test_payment_without_customer_name_gets_unknown_fallback():
    def handler(request: httpx.Request) -> httpx.Response:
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
                                                    "value": 850,
                                                    "name": "",
                                                    "description": "اجار نجار",
                                                    "currency": "SYP",
                                                    "kind": "payment",
                                                }
                                            ],
                                        }
                                    ]
                                },
                                ensure_ascii=False,
                            )
                        }
                    }
                ]
            },
        )

    parser = AIParser(make_settings(), transport=httpx.MockTransport(handler))
    payments = await parser.parse("850 اجار نجار", default_month=12)

    assert len(payments) == 1
    assert payments[0].value == 850
    assert payments[0].name == "غير معروف"
    assert payments[0].description == "اجار نجار"
    assert payments[0].month == 12


async def test_negative_refund_and_arabic_currency_are_normalized():
    def handler(request: httpx.Request) -> httpx.Response:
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
                                                    "value": -75,
                                                    "name": "أحمد",
                                                    "description": "ترجيع",
                                                    "currency": "دولار",
                                                    "kind": "payment",
                                                }
                                            ],
                                        }
                                    ]
                                },
                                ensure_ascii=False,
                            )
                        }
                    }
                ]
            },
        )

    parser = AIParser(make_settings(), transport=httpx.MockTransport(handler))
    payments = await parser.parse("ترجيع 75 دولار لأحمد")

    assert len(payments) == 1
    assert payments[0].value == -75
    assert payments[0].kind == "refund"
    assert payments[0].currency == "USD"


async def test_parse_many_maps_results_by_index():
    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        messages = json.loads(payload["messages"][1]["content"])["messages"]
        assert [message["index"] for message in messages] == [0, 1]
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
                                            "index": 1,
                                            "payments": [
                                                {
                                                    "value": 20,
                                                    "name": "Sara",
                                                    "description": "",
                                                    "currency": "SYP",
                                                    "kind": "payment",
                                                }
                                            ],
                                        }
                                    ]
                                }
                            )
                        }
                    }
                ]
            },
        )

    parser = AIParser(make_settings(), transport=httpx.MockTransport(handler))
    results = await parser.parse_many(["first", "second"], [10, 11])

    assert results[0] == []
    assert len(results[1]) == 1
    assert results[1][0].name == "Sara"
    assert results[1][0].month == 11


async def test_parse_retries_without_response_format():
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        payload = json.loads(request.content)
        if calls == 1:
            assert "response_format" in payload
            return httpx.Response(400, json={"error": {"message": "unsupported"}})
        assert "response_format" not in payload
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": '{"results":[{"index":0,"payments":[]}]}'
                        }
                    }
                ]
            },
        )

    parser = AIParser(make_settings(), transport=httpx.MockTransport(handler))

    assert await parser.parse("hello") == []
    assert calls == 2


async def test_parse_raises_on_http_error():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"error": {"message": "boom"}})

    parser = AIParser(make_settings(), transport=httpx.MockTransport(handler))

    with pytest.raises(AIParseError, match="500"):
        await parser.parse("hello")


async def test_disabled_parser_does_not_call_network():
    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("network should not be used")

    parser = AIParser(
        make_settings(openrouter_api_key=""),
        transport=httpx.MockTransport(handler),
    )

    assert parser.enabled is False
    assert await parser.parse("hello") == []
