from datetime import datetime

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.security import normalize_channel_input, validate_bot_token
from app.services.currencies import (
    DEFAULT_CURRENCY,
    SUPPORTED_CURRENCY_CODES,
    normalize_currency_code,
    validate_currency_codes,
)


def _clean_currency_code(value: str) -> str:
    normalized = normalize_currency_code(value)
    if normalized is None:
        raise ValueError("Unsupported currency")
    return normalized


class ListenerCreate(BaseModel):
    label: str | None = Field(default=None, max_length=100)
    channel_input: str = Field(min_length=1, max_length=255)
    bot_token: str = Field(min_length=20, max_length=255)
    default_currency: str = DEFAULT_CURRENCY
    accepted_currencies: list[str] | None = None

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("channel_input")
    @classmethod
    def clean_channel(cls, value: str) -> str:
        return normalize_channel_input(value)

    @field_validator("bot_token")
    @classmethod
    def clean_token(cls, value: str) -> str:
        return validate_bot_token(value)

    @field_validator("default_currency")
    @classmethod
    def clean_currency(cls, value: str) -> str:
        return _clean_currency_code(value)

    @field_validator("accepted_currencies")
    @classmethod
    def clean_accepted_currencies(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return validate_currency_codes(value)

    @model_validator(mode="after")
    def validate_currency_scope(self):
        if self.accepted_currencies is None:
            self.accepted_currencies = list(SUPPORTED_CURRENCY_CODES)
        if self.default_currency not in self.accepted_currencies:
            raise ValueError("default_currency must be one of accepted_currencies")
        return self


class ListenerUpdate(BaseModel):
    label: str | None = Field(default=None, max_length=100)
    channel_input: str | None = Field(default=None, max_length=255)
    bot_token: str | None = Field(default=None, max_length=255)
    default_currency: str | None = None
    accepted_currencies: list[str] | None = None

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("channel_input")
    @classmethod
    def clean_channel(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_channel_input(value)

    @field_validator("bot_token")
    @classmethod
    def clean_token(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return validate_bot_token(value)

    @field_validator("default_currency")
    @classmethod
    def clean_currency(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_currency_code(value)

    @field_validator("accepted_currencies")
    @classmethod
    def clean_accepted_currencies(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return validate_currency_codes(value)


class ListenerOut(BaseModel):
    ref: str
    label: str | None
    status: str
    last_error: str | None
    last_error_at: datetime | None
    created_at: datetime
    updated_at: datetime
    default_currency: str = DEFAULT_CURRENCY
    accepted_currencies: list[str] = Field(
        default_factory=lambda: list(SUPPORTED_CURRENCY_CODES)
    )
    payment_count: int = 0
    totals: dict[str, float] = Field(default_factory=dict)
    total_value: float = 0.0
    total_usd: float = 0.0
    payments_today: int = 0
    last_payment_at: datetime | None = None
    last_activity_at: datetime | None = None


class MessageResponse(BaseModel):
    message: str
