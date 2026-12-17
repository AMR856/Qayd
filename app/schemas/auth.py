import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    is_active: bool
    created_at: datetime

# # 1. Check key validity and account status


# # 2. Test a minimal chat completion
# curl -i https://openrouter.ai/api/v1/chat/completions \
#   -H "Authorization: Bearer $OPENROUTER_API_KEY" \
#   -H "Content-Type: application/json" \
#   -H "HTTP-Referer: https://localhost" \
#   -H "X-Title: ParserTest" \
#   -d '{"model":"openrouter/free","messages":[{"role":"user","content":"Reply with OK"}]}'
