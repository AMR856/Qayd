import base64
import binascii
import hashlib
import hmac
import os
import re
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken

PASSWORD_HASHER = PasswordHasher()

BOT_TOKEN_RE = re.compile(r"^\d+:[A-Za-z0-9_-]{20,}$")
NUMERIC_CHANNEL_RE = re.compile(r"^-?\d+$")
USERNAME_CHANNEL_RE = re.compile(r"^@[A-Za-z][A-Za-z0-9_]{4,}$")
TELEGRAM_LINK_RE = re.compile(
    r"^(?:https?://)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)/(.+)$",
    re.IGNORECASE,
)
PRIVATE_CHANNEL_LINK_RE = re.compile(r"^c/(\d+)(?:/\d+)?$", re.IGNORECASE)
PUBLIC_CHANNEL_LINK_RE = re.compile(r"^(?:s/)?([A-Za-z][A-Za-z0-9_]{4,})(?:/\d+)?$", re.I)
ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


class AuthError(Exception):
    pass


def hash_password(password: str) -> str:
    return PASSWORD_HASHER.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return PASSWORD_HASHER.verify(password_hash, password)
    except (VerifyMismatchError, ValueError):
        return False


def _token_expire_days() -> int:
    return int(os.getenv("ACCESS_TOKEN_EXPIRE_DAYS", "7"))


def _jwt_secret() -> str:
    return os.getenv("JWT_SECRET", "dev-only-change-me")


def create_access_token(user_id: uuid.UUID, token_version: int = 0) -> str:
    expires = datetime.now(UTC) + timedelta(days=_token_expire_days())
    payload = {
        "sub": str(user_id),
        "ver": token_version,
        "exp": expires,
        "iat": datetime.now(UTC),
    }
    return jwt.encode(payload, _jwt_secret(), algorithm="HS256")


_REF_CONTEXT = b"qayd-ref-v1:"


def encode_ref(value: str | int) -> str:
    raw = str(value).encode()
    signature = hmac.new(
        _jwt_secret().encode(), _REF_CONTEXT + raw, hashlib.sha256
    ).digest()[:12]
    return base64.urlsafe_b64encode(raw + b"." + signature).decode().rstrip("=")


def decode_ref(ref: str) -> str:
    try:
        padded = ref + "=" * (-len(ref) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode())
    except (ValueError, TypeError, binascii.Error) as error:
        raise ValueError("Invalid reference") from error
    if len(decoded) < 14:
        raise ValueError("Invalid reference")
    raw_with_dot, signature = decoded[:-12], decoded[-12:]
    if not raw_with_dot.endswith(b"."):
        raise ValueError("Invalid reference")
    raw = raw_with_dot[:-1]
    expected = hmac.new(
        _jwt_secret().encode(), _REF_CONTEXT + raw, hashlib.sha256
    ).digest()[:12]
    if not hmac.compare_digest(signature, expected):
        raise ValueError("Invalid reference")
    try:
        return raw.decode()
    except UnicodeDecodeError as error:
        raise ValueError("Invalid reference") from error


def decode_access_token(token: str) -> tuple[uuid.UUID, int]:
    try:
        payload = jwt.decode(token, _jwt_secret(), algorithms=["HS256"])
        return uuid.UUID(payload["sub"]), int(payload.get("ver", 0))
    except (jwt.PyJWTError, KeyError, ValueError) as error:
        raise AuthError("Invalid or expired session") from error


def _fernet() -> Fernet:
    key = os.getenv("ENCRYPTION_KEY", "")
    if not key:
        raise RuntimeError("ENCRYPTION_KEY is not configured")
    try:
        return Fernet(key.encode())
    except (ValueError, TypeError) as error:
        raise RuntimeError("ENCRYPTION_KEY is not a valid Fernet key") from error


def encrypt_token(token: str) -> str:
    return _fernet().encrypt(token.encode()).decode()


def decrypt_token(encrypted: str) -> str:
    try:
        return _fernet().decrypt(encrypted.encode()).decode()
    except InvalidToken as error:
        raise RuntimeError("Stored bot token could not be decrypted") from error


def token_fingerprint(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def token_hint(token: str) -> str:
    prefix = token.split(":", 1)[0]
    return f"{prefix}:\u2022\u2022\u2022\u2022{token[-4:]}"


def validate_bot_token(token: str) -> str:
    token = token.strip()
    if not BOT_TOKEN_RE.match(token):
        raise ValueError("Bot token format looks invalid")
    return token


def normalize_channel_input(value: str) -> str:
    value = value.translate(ARABIC_DIGITS).strip()
    if not value:
        raise ValueError("Channel id is required")
    link_match = TELEGRAM_LINK_RE.match(value)
    if link_match:
        path = link_match.group(1).split("?", 1)[0].split("#", 1)[0].strip("/")
        if path.startswith("+") or path.lower().startswith("joinchat/"):
            raise ValueError(
                "Invite links cannot be resolved. Add the bot to the channel, "
                "then use Find channel ID."
            )
        private_match = PRIVATE_CHANNEL_LINK_RE.match(path)
        if private_match:
            return f"-100{private_match.group(1)}"
        public_match = PUBLIC_CHANNEL_LINK_RE.match(path)
        if public_match:
            return f"@{public_match.group(1)}"
        raise ValueError(
            "Unsupported Telegram link. Paste a public channel link or a post link such as https://t.me/c/1234567890/45"
        )
    if NUMERIC_CHANNEL_RE.match(value):
        return value
    if not value.startswith("@"):
        value = f"@{value}"
    if not USERNAME_CHANNEL_RE.match(value):
        raise ValueError(
            "Channel must be a numeric id (e.g. -1001234567890), @username, or t.me link"
        )
    return value
