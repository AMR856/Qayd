from pydantic import BaseModel, Field, field_validator

from app.core.security import normalize_channel_input, validate_bot_token


class TokenValidationRequest(BaseModel):
    bot_token: str = Field(min_length=20, max_length=255)

    @field_validator("bot_token")
    @classmethod
    def clean_token(cls, value: str) -> str:
        return validate_bot_token(value)


class TokenValidationOut(BaseModel):
    id: int
    username: str | None
    first_name: str | None
    can_join_groups: bool = False
    can_read_all_group_messages: bool = False
    webhook_url: str | None = None


class FindChannelRequest(BaseModel):
    bot_token: str = Field(min_length=20, max_length=255)

    @field_validator("bot_token")
    @classmethod
    def clean_token(cls, value: str) -> str:
        return validate_bot_token(value)


class ChannelCheckRequest(BaseModel):
    bot_token: str = Field(min_length=20, max_length=255)
    channel_input: str = Field(min_length=1, max_length=255)

    @field_validator("bot_token")
    @classmethod
    def clean_token(cls, value: str) -> str:
        return validate_bot_token(value)

    @field_validator("channel_input")
    @classmethod
    def clean_channel(cls, value: str) -> str:
        return normalize_channel_input(value)


class ChannelCheckOut(BaseModel):
    chat_id: int
    chat_type: str
    title: str | None
    username: str | None = None
    bot_status: str | None
    is_admin: bool
    can_read: bool
    message: str


class ChannelDiscoveryOut(BaseModel):
    chats: list[ChannelCheckOut]
