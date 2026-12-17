from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.payment import PaymentOut


# Define Pydantic models for log output and pagination
class LogOut(BaseModel):
    ref: str
    kind: str
    level: str
    text: str
    edited_at: datetime | None = None
    parsed_count: int
    created_at: datetime


# Define a Pydantic model for paginated log output with a list of LogOut items
# and an optional next_before_id for pagination
class LogDetailOut(LogOut):
    payments: list[PaymentOut] = Field(default_factory=list)


class LogPage(BaseModel):
    items: list[LogOut]
    next_before: str | None


class LogDeleteRequest(BaseModel):
    refs: list[str] = Field(min_length=1)


class LogDeleteResult(BaseModel):
    deleted: int
