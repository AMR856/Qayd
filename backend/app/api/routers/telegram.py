from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.api.deps import CurrentUser, SessionDep
from app.core.security import token_fingerprint
from app.models.listener import BotListener
from app.schemas.telegram import (
    ChannelCheckOut,
    ChannelCheckRequest,
    ChannelDiscoveryOut,
    FindChannelRequest,
    TokenValidationOut,
    TokenValidationRequest,
)
from app.services.telegram import (
    ChannelInfo,
    TelegramClient,
    TelegramError,
    discover_channels,
    inspect_channel,
)

router = APIRouter(prefix="/telegram", tags=["telegram"])


def _http_error(error: TelegramError) -> HTTPException:
    if error.code == "invalid_token":
        status_code = status.HTTP_400_BAD_REQUEST
    elif error.code == "rate_limited":
        status_code = status.HTTP_429_TOO_MANY_REQUESTS
    elif error.code in ("network_error", "bad_response"):
        status_code = status.HTTP_502_BAD_GATEWAY
    elif error.code in ("polling_conflict", "webhook_conflict"):
        status_code = status.HTTP_409_CONFLICT
    else:
        status_code = status.HTTP_400_BAD_REQUEST
    return HTTPException(status_code=status_code, detail=error.message)


def _channel_info_out(info: ChannelInfo) -> ChannelCheckOut:
    if info.member_error:
        message = "The bot cannot access this channel. Add the bot to the channel first."
    elif info.chat_type == "channel" and not info.is_admin:
        message = "The bot must be an administrator of the channel to read channel posts."
    elif info.chat_type != "channel" and info.member_status in (None, "left", "kicked"):
        message = "The bot is not a member of this group."
    elif info.is_admin:
        message = "The bot is an administrator of this chat."
    else:
        message = "The bot is a member of this group."
    return ChannelCheckOut(
        chat_id=info.chat_id,
        chat_type=info.chat_type,
        title=info.title,
        username=info.username,
        bot_status=info.member_status,
        is_admin=info.is_admin,
        can_read=info.can_read,
        message=message,
    )


@router.post("/validate-token", response_model=TokenValidationOut)
async def validate_token(payload: TokenValidationRequest, _user: CurrentUser):
    client = TelegramClient(payload.bot_token)
    try:
        me = await client.get_me()
        webhook = await client.get_webhook_info()
    except TelegramError as error:
        raise _http_error(error) from error
    finally:
        await client.close()
    return TokenValidationOut(
        id=int(me.get("id") or 0),
        username=me.get("username"),
        first_name=me.get("first_name"),
        can_join_groups=bool(me.get("can_join_groups")),
        can_read_all_group_messages=bool(me.get("can_read_all_group_messages")),
        webhook_url=webhook.get("url") or None,
    )


@router.post("/check-channel", response_model=ChannelCheckOut)
async def check_channel(payload: ChannelCheckRequest, _user: CurrentUser):
    client = TelegramClient(payload.bot_token)
    try:
        me = await client.get_me()
        info = await inspect_channel(client, payload.channel_input, int(me.get("id") or 0))
    except TelegramError as error:
        raise _http_error(error) from error
    finally:
        await client.close()
    return _channel_info_out(info)


@router.post("/find-channel", response_model=ChannelDiscoveryOut)
async def find_channel(payload: FindChannelRequest, _user: CurrentUser, session: SessionDep):
    fingerprint = token_fingerprint(payload.bot_token)
    duplicate = await session.scalar(
        select(BotListener.id).where(BotListener.token_fingerprint == fingerprint)
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This bot token is already registered. Use Check channel instead.",
        )
    client = TelegramClient(payload.bot_token)
    try:
        infos = await discover_channels(client)
    except TelegramError as error:
        raise _http_error(error) from error
    finally:
        await client.close()
    return ChannelDiscoveryOut(chats=[_channel_info_out(info) for info in infos])
