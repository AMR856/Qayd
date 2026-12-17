import json

import httpx
import pytest
from httpx import AsyncClient

from app.api.routers import telegram as telegram_router
from app.core.security import normalize_channel_input
from app.db.session import SessionLocal
from app.models.listener import BotListener
from app.services.telegram import TelegramClient
from tests.conftest import bot_token, create_user
from tests.test_listeners import create_listener, listener_uuid

TOKEN = bot_token("T")


def _ok(result: dict, status_code: int = 200) -> httpx.Response:
    return httpx.Response(status_code, json={"ok": True, "result": result})


def _error(code: int, description: str) -> httpx.Response:
    return httpx.Response(
        code,
        json={"ok": False, "error_code": code, "description": description},
    )


def _install(monkeypatch, handler) -> None:
    def factory(token: str) -> TelegramClient:
        return TelegramClient(token, transport=httpx.MockTransport(handler))

    monkeypatch.setattr(telegram_router, "TelegramClient", factory)


def _bot_me(**overrides) -> dict:
    me = {
        "id": 42,
        "is_bot": True,
        "first_name": "Qayd",
        "username": "qayd_bot",
        "can_join_groups": True,
        "can_read_all_group_messages": False,
    }
    me.update(overrides)
    return me


async def test_validate_token_requires_auth(client: AsyncClient):
    response = await client.post("/api/telegram/validate-token", json={"bot_token": TOKEN})
    assert response.status_code == 401


async def test_validate_token_returns_bot_info(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getWebhookInfo"):
            return _ok({"url": ""})
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/validate-token", json={"bot_token": TOKEN})

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == 42
    assert body["username"] == "qayd_bot"
    assert body["first_name"] == "Qayd"
    assert body["can_join_groups"] is True
    assert body["webhook_url"] is None


async def test_validate_token_reports_webhook(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getWebhookInfo"):
            return _ok({"url": "https://example.com/hook"})
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/validate-token", json={"bot_token": TOKEN})

    assert response.status_code == 200
    assert response.json()["webhook_url"] == "https://example.com/hook"


async def test_validate_token_invalid_token(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        return _error(401, "Unauthorized")

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/validate-token", json={"bot_token": TOKEN})

    assert response.status_code == 400
    assert response.json()["detail"] == "The bot token is invalid or has been revoked."


async def test_validate_token_network_error(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("boom")

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/validate-token", json={"bot_token": TOKEN})

    assert response.status_code == 502
    assert "Could not reach Telegram" in response.json()["detail"]


async def test_check_channel_admin(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getChat"):
            return _ok({"id": -1001234567890, "type": "channel", "title": "Main channel"})
        if request.url.path.endswith("/getChatMember"):
            return _ok({"status": "administrator"})
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post(
        "/api/telegram/check-channel",
        json={"bot_token": TOKEN, "channel_input": "@main_channel"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["chat_id"] == -1001234567890
    assert body["title"] == "Main channel"
    assert body["bot_status"] == "administrator"
    assert body["is_admin"] is True
    assert body["can_read"] is True


async def test_check_channel_not_admin(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getChat"):
            return _ok({"id": -1001234567890, "type": "channel", "title": "Main channel"})
        if request.url.path.endswith("/getChatMember"):
            return _ok({"status": "member"})
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post(
        "/api/telegram/check-channel",
        json={"bot_token": TOKEN, "channel_input": "-1001234567890"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["is_admin"] is False
    assert body["can_read"] is False
    assert "administrator" in body["message"]


async def test_check_channel_member_error(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getChat"):
            return _ok({"id": -1001234567890, "type": "channel", "title": "Main channel"})
        if request.url.path.endswith("/getChatMember"):
            return _error(400, "Bad Request: user not found")
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post(
        "/api/telegram/check-channel",
        json={"bot_token": TOKEN, "channel_input": "-1001234567890"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["bot_status"] is None
    assert body["can_read"] is False
    assert "Add the bot to the channel" in body["message"]


async def test_check_channel_group_member(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getChat"):
            return _ok({"id": -100123456, "type": "supergroup", "title": "Group"})
        if request.url.path.endswith("/getChatMember"):
            return _ok({"status": "member"})
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post(
        "/api/telegram/check-channel",
        json={"bot_token": TOKEN, "channel_input": "-100123456"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["is_admin"] is False
    assert body["can_read"] is True
    assert body["message"] == "The bot is a member of this group."


async def test_check_channel_invalid_chat(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getChat"):
            return _error(400, "Bad Request: chat not found")
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post(
        "/api/telegram/check-channel",
        json={"bot_token": TOKEN, "channel_input": "@missing_channel"},
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Bad Request: chat not found"


async def test_find_channel_requires_auth(client: AsyncClient):
    response = await client.post("/api/telegram/find-channel", json={"bot_token": TOKEN})
    assert response.status_code == 401


async def test_find_channel_discovers_candidates(client: AsyncClient, monkeypatch):
    updates = [
        {
            "update_id": 1,
            "channel_post": {
                "chat": {
                    "id": -1001111111111,
                    "type": "channel",
                    "title": "Main channel",
                    "username": "main_channel",
                }
            },
        },
        {
            "update_id": 2,
            "my_chat_member": {
                "chat": {
                    "id": -1002222222222,
                    "type": "channel",
                    "title": "Private channel",
                }
            },
        },
        {
            "update_id": 3,
            "message": {"chat": {"id": 12345, "type": "private", "title": "DM"}},
        },
        {
            "update_id": 4,
            "message": {
                "chat": {
                    "id": -1001111111111,
                    "type": "channel",
                    "title": "Main channel",
                    "username": "main_channel",
                }
            },
        },
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getWebhookInfo"):
            return _ok({"url": ""})
        if request.url.path.endswith("/getUpdates"):
            return _ok(updates)
        if request.url.path.endswith("/getChatMember"):
            payload = json.loads(request.content)
            if payload["chat_id"] == -1001111111111:
                return _ok({"status": "administrator"})
            return _error(400, "Bad Request: user not found")
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/find-channel", json={"bot_token": TOKEN})

    assert response.status_code == 200, response.text
    chats = {chat["chat_id"]: chat for chat in response.json()["chats"]}
    assert set(chats) == {-1001111111111, -1002222222222}
    main = chats[-1001111111111]
    assert main["title"] == "Main channel"
    assert main["username"] == "main_channel"
    assert main["bot_status"] == "administrator"
    assert main["is_admin"] is True
    assert main["can_read"] is True
    private = chats[-1002222222222]
    assert private["title"] == "Private channel"
    assert private["username"] is None
    assert private["is_admin"] is False
    assert private["can_read"] is False
    assert "Add the bot to the channel" in private["message"]


async def test_find_channel_returns_empty_list(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getWebhookInfo"):
            return _ok({"url": ""})
        if request.url.path.endswith("/getUpdates"):
            return _ok([])
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/find-channel", json={"bot_token": TOKEN})

    assert response.status_code == 200
    assert response.json() == {"chats": []}


async def test_find_channel_rejects_registered_token(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("Telegram should not be called")

    _install(monkeypatch, handler)
    await create_user(client)
    await create_listener(client, TOKEN)

    response = await client.post("/api/telegram/find-channel", json={"bot_token": TOKEN})

    assert response.status_code == 409
    assert "already registered" in response.json()["detail"]


async def test_find_channel_rejects_webhook(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getWebhookInfo"):
            return _ok({"url": "https://example.com/hook"})
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/find-channel", json={"bot_token": TOKEN})

    assert response.status_code == 409
    assert "webhook" in response.json()["detail"]


async def test_find_channel_reports_polling_conflict(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getMe"):
            return _ok(_bot_me())
        if request.url.path.endswith("/getWebhookInfo"):
            return _ok({"url": ""})
        if request.url.path.endswith("/getUpdates"):
            return _error(409, "Conflict: terminated by other getUpdates request")
        raise AssertionError(request.url.path)

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/find-channel", json={"bot_token": TOKEN})

    assert response.status_code == 409
    assert "already being polled" in response.json()["detail"]


async def test_find_channel_invalid_token(client: AsyncClient, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        return _error(401, "Unauthorized")

    _install(monkeypatch, handler)
    await create_user(client)

    response = await client.post("/api/telegram/find-channel", json={"bot_token": TOKEN})

    assert response.status_code == 400
    assert response.json()["detail"] == "The bot token is invalid or has been revoked."


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("https://t.me/main_channel", "@main_channel"),
        ("t.me/main_channel/123", "@main_channel"),
        ("https://t.me/s/main_channel/123", "@main_channel"),
        ("https://telegram.me/main_channel", "@main_channel"),
        ("https://t.me/c/1234567890", "-1001234567890"),
        ("https://t.me/c/1234567890/45", "-1001234567890"),
        ("t.me/c/1234567890/45?single", "-1001234567890"),
        ("@main_channel", "@main_channel"),
        ("-1001234567890", "-1001234567890"),
    ],
)
def test_normalize_channel_input_links(raw: str, expected: str):
    assert normalize_channel_input(raw) == expected


@pytest.mark.parametrize("raw", ["https://t.me/+AbCdEfGhIj", "t.me/joinchat/AbCdEfGhIj"])
def test_normalize_channel_input_rejects_invite_links(raw: str):
    with pytest.raises(ValueError, match="Invite links"):
        normalize_channel_input(raw)


def test_normalize_channel_input_rejects_unsupported_link():
    with pytest.raises(ValueError, match="Unsupported Telegram link"):
        normalize_channel_input("https://t.me/share/url?url=https://example.com")


async def test_create_listener_accepts_channel_links(client: AsyncClient):
    await create_user(client)
    response = await client.post(
        "/api/listeners",
        json={
            "channel_input": "https://t.me/c/1234567890/45",
            "bot_token": bot_token("L"),
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert "channel_input" not in body
    async with SessionLocal() as session:
        stored = await session.get(BotListener, listener_uuid(body))
    assert stored is not None
    assert stored.channel_input == "-1001234567890"
