import json
import logging
import re
from typing import Any

import httpx

from app.core.config import Settings
from app.services.parser import ARABIC_DIGITS, PaymentData, clean_description

logger = logging.getLogger(__name__)

BATCH_SIZE = 20
CURRENCIES = {"SYP", "USD"}
KINDS = {"payment", "refund"}
UNKNOWN_NAME = "غير معروف"

SYSTEM_PROMPT = """You are a precise payment extraction engine for Arabic chat messages used by \
internet-service resellers in Syria.

The user message is a JSON object shaped like:
{"messages":[{"index":0,"text":"...","default_month":10}]}

Extract every payment, refund, balance top-up, invoice, subscription, installation, or package \
sale from each chat message. Messages may contain multiple payments on separate lines.
Treat each message independently; never merge separate payments.

Rules:
- value: the positive numeric amount exactly as written. Expand Arabic digits and words such as \
الف/ألف to thousands, and remove thousands separators.
- kind: "refund" for returns/refunds (ترجيع، إرجاع، ارجاع، مرتجع), otherwise "payment".
- currency: "USD" when the amount is in dollars ($, دولار, USD), otherwise "SYP".
- month: an integer 1-12 when the message names a month (for example شهر 10); otherwise use \
default_month when it is provided; otherwise null.
- name: the customer/person the payment belongs to, exactly as written. Never include the amount \
or purpose keywords. Use an empty string when the message does not name a customer.
- description: the full payment purpose exactly as written, including every purpose word (for \
example اجار نجار، فاتورة، باقة، ترصيد، اشتراك، صيانة), without the name, amount, or currency. \
Never put currency names or codes in the description: ليرة، ليرة سوري، ليرة سورية، ليرات، دولار، \
SYP, USD, $. The currency field already captures the currency. Use an empty string when there is \
no purpose.
- source: the payment channel when present (for example كاش، شام كاش، بيد أحمد); otherwise null.
- Ignore greetings, totals, headers, and any message that is not a payment.
- If nothing is extractable, return an empty payments array for that message.

Return ONLY valid JSON in exactly this shape:
{"results":[{"index":0,"payments":[{"value":1500,"name":"...","description":"فاتورة",\
"month":10,"source":"كاش","currency":"SYP","kind":"payment"}]}]}"""


class AIParseError(Exception):
    pass


def _strip_json(content: str) -> str:
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _parse_json(content: str) -> Any:
    text = _strip_json(content)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end <= start:
            raise AIParseError("The AI response was not valid JSON") from None
        try:
            return json.loads(text[start : end + 1])
        except json.JSONDecodeError as error:
            raise AIParseError("The AI response was not valid JSON") from error


def _to_float(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        text = value.translate(ARABIC_DIGITS).replace(",", "").strip()
        match = re.search(r"-?\d+(?:\.\d+)?", text)
        if match:
            return float(match.group(0))
    return None


def _to_month(value: Any, default_month: int | None) -> int | None:
    month = None
    if not isinstance(value, bool):
        try:
            month = int(value)
        except (TypeError, ValueError):
            month = None
    if month is not None and 1 <= month <= 12:
        return month
    if default_month is not None and 1 <= default_month <= 12:
        return default_month
    return None


def _to_payment(raw: Any, default_month: int | None) -> PaymentData | None:
    if not isinstance(raw, dict):
        return None
    value = _to_float(raw.get("value"))
    name = str(raw.get("name") or "").strip() or UNKNOWN_NAME
    if value is None or value == 0:
        return None
    kind = str(raw.get("kind") or "payment").strip().lower()
    if value < 0:
        kind = "refund"
    if kind not in KINDS:
        kind = "payment"
    currency_text = str(raw.get("currency") or "SYP").strip()
    currency = currency_text.upper()
    if currency == "USD" or "دولار" in currency_text or currency_text == "$":
        currency = "USD"
    elif currency not in CURRENCIES:
        currency = "SYP"
    source = str(raw.get("source") or "").strip() or "كاش"
    description = clean_description(str(raw.get("description") or ""))
    if kind == "refund":
        value = -abs(value)
    return PaymentData(
        value=value,
        name=name,
        description=description,
        month=_to_month(raw.get("month"), default_month),
        source=source,
        currency=currency,
        kind=kind,
    )


class AIParser:
    def __init__(
        self,
        settings: Settings,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self._api_key = settings.openrouter_api_key.strip()
        self._model = settings.openrouter_model
        self._base_url = settings.openrouter_base_url.rstrip("/")
        self._timeout = settings.openrouter_timeout_seconds
        self._site_url = settings.openrouter_site_url.strip()
        self._app_name = settings.openrouter_app_name.strip()
        self._transport = transport

    @property
    def enabled(self) -> bool:
        return bool(self._api_key) and bool(self._model)

    async def parse(
        self, text: str, default_month: int | None = None
    ) -> list[PaymentData]:
        results = await self.parse_many([text], [default_month])
        return results[0]

    async def parse_many(
        self,
        texts: list[str],
        default_months: list[int | None] | None = None,
    ) -> list[list[PaymentData]]:
        if len(texts) == 0:
            return []
        if default_months is None:
            default_months = [None] * len(texts)
        if len(default_months) != len(texts):
            raise ValueError("default_months must match texts")

        results: list[list[PaymentData]] = [[] for _ in texts]
        if not self.enabled:
            return results

        for start in range(0, len(texts), BATCH_SIZE):
            end = min(start + BATCH_SIZE, len(texts))
            batch = [
                {
                    "index": index,
                    "text": texts[index],
                    "default_month": default_months[index],
                }
                for index in range(start, end)
            ]
            batch_results = await self._request(batch, default_months[start:end], start)
            for index, payments in batch_results.items():
                results[index] = payments
        return results

    async def _request(
        self,
        messages: list[dict[str, Any]],
        default_months: list[int | None],
        offset: int,
    ) -> dict[int, list[PaymentData]]:
        payload: dict[str, Any] = {
            "model": self._model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": json.dumps(
                        {"messages": messages}, ensure_ascii=False
                    ),
                },
            ],
            "temperature": 0,
            "response_format": {"type": "json_object"},
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        if self._site_url:
            headers["HTTP-Referer"] = self._site_url
        if self._app_name:
            headers["X-Title"] = self._app_name

        async with httpx.AsyncClient(
            timeout=self._timeout, transport=self._transport
        ) as client:
            response = await client.post(
                f"{self._base_url}/chat/completions", headers=headers, json=payload
            )
            if response.status_code in (400, 422) and "response_format" in payload:
                payload.pop("response_format", None)
                response = await client.post(
                    f"{self._base_url}/chat/completions", headers=headers, json=payload
                )

        if response.status_code >= 400:
            raise AIParseError(self._error_message(response))
        content = self._content(response)
        data = _parse_json(content)

        raw_results = data.get("results") if isinstance(data, dict) else None
        if raw_results is None and isinstance(data, dict) and "payments" in data:
            raw_results = [{"index": 0, "payments": data.get("payments")}]
        if not isinstance(raw_results, list):
            raise AIParseError("The AI response did not contain a results list")

        parsed: dict[int, list[PaymentData]] = {}
        for item in raw_results:
            if not isinstance(item, dict):
                continue
            try:
                local_index = int(item.get("index"))
            except (TypeError, ValueError):
                continue
            if not 0 <= local_index < len(messages):
                continue
            default_month = default_months[local_index]
            payments = item.get("payments")
            if not isinstance(payments, list):
                continue
            bucket = parsed.setdefault(offset + local_index, [])
            for raw_payment in payments:
                payment = _to_payment(raw_payment, default_month)
                if payment is not None:
                    bucket.append(payment)
        return parsed

    @staticmethod
    def _content(response: httpx.Response) -> str:
        try:
            data = response.json()
        except ValueError as error:
            raise AIParseError("OpenRouter returned an unreadable response") from error
        choices = data.get("choices") if isinstance(data, dict) else None
        if not isinstance(choices, list) or not choices:
            raise AIParseError("OpenRouter returned no choices")
        message = choices[0].get("message") if isinstance(choices[0], dict) else None
        content = message.get("content") if isinstance(message, dict) else None
        if isinstance(content, list):
            content = "".join(
                str(part.get("text") or "")
                for part in content
                if isinstance(part, dict)
            )
        if not isinstance(content, str) or not content.strip():
            raise AIParseError("OpenRouter returned an empty response")
        return content

    @staticmethod
    def _error_message(response: httpx.Response) -> str:
        detail = ""
        try:
            data = response.json()
        except ValueError:
            data = None
        if isinstance(data, dict):
            error = data.get("error")
            if isinstance(error, dict):
                detail = str(error.get("message") or "")
            elif isinstance(error, str):
                detail = error
        detail = detail.strip() or response.text.strip()
        if len(detail) > 300:
            detail = detail[:300]
        return f"OpenRouter request failed ({response.status_code}): {detail or 'unknown error'}"
