import re
from collections.abc import Iterable
from dataclasses import dataclass

DEFAULT_CURRENCY = "SYP"
MULTIPLIER_PATTERN = r"الف|ألف|آلاف|ألاف"


@dataclass(frozen=True)
class Currency:
    code: str
    name_en: str
    name_ar: str
    symbol: str
    markers: tuple[str, ...]


CURRENCIES: tuple[Currency, ...] = (
    Currency(
        code="SYP",
        name_en="Syrian Pound",
        name_ar="الليرة السورية",
        symbol="ل.س",
        markers=(
            r"(?:ال)?لير(?:ة|ات)(?:\s*(?:ال)?(?:سورية|سوري|سوريا|سوريه))?",
            r"ل\.?\s*س\.?",
            r"SYP",
        ),
    ),
    Currency(
        code="EGP",
        name_en="Egyptian Pound",
        name_ar="الجنيه المصري",
        symbol="ج.م",
        markers=(
            r"جنيه(?:ات|ين|ًا|اً|ا)?(?:\s*(?:مصرية|مصرى|مصري))?",
            r"جني(?:ه|ة|ها|هات)?(?:\s*(?:مصرية|مصرى|مصري))?",
            r"ج\.?\s*م\.?",
            r"E\.?\s*P\.?",
            r"EGP",
            r"L\.?\s*E\.?",
            r"E£",
            r"pounds?",
        ),
    ),
    Currency(
        code="USD",
        name_en="US Dollar",
        name_ar="الدولار الأمريكي",
        symbol="$",
        markers=(
            r"\$",
            r"دولار(?:ات)?(?:\s*أمريكي(?:ة)?)?",
            r"USD",
        ),
    ),
)

_CURRENCY_BY_CODE = {currency.code: currency for currency in CURRENCIES}
SUPPORTED_CURRENCY_CODES = tuple(currency.code for currency in CURRENCIES)


def _marker_pattern(currency: Currency) -> str:
    return "(?:" + "|".join(currency.markers) + ")"


CURRENCY_MARKER_PATTERNS = {
    currency.code: _marker_pattern(currency) for currency in CURRENCIES
}
COMBINED_CURRENCY_MARKERS = "(?:" + "|".join(CURRENCY_MARKER_PATTERNS.values()) + ")"
CURRENCY_MARKER_RES = {
    code: re.compile(rf"^(?:{pattern})$", re.IGNORECASE)
    for code, pattern in CURRENCY_MARKER_PATTERNS.items()
}


def get_currency(code: str | None) -> Currency | None:
    return _CURRENCY_BY_CODE.get(str(code or "").strip().upper())


def normalize_currency_code(code: str | None) -> str | None:
    currency = get_currency(code)
    return currency.code if currency is not None else None


def normalize_currency_codes(codes: Iterable[str] | None) -> list[str]:
    seen: set[str] = set()
    for raw in codes or ():
        code = normalize_currency_code(raw)
        if code is not None:
            seen.add(code)
    return [currency.code for currency in CURRENCIES if currency.code in seen]


def validate_currency_codes(codes: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    for raw in codes:
        code = normalize_currency_code(raw)
        if code is None:
            raise ValueError(f"Unsupported currency: {raw}")
        seen.add(code)
    if not seen:
        raise ValueError("At least one accepted currency is required")
    return [currency.code for currency in CURRENCIES if currency.code in seen]


def currency_from_text(text: str | None, default: str = DEFAULT_CURRENCY) -> str:
    value = str(text or "").strip()
    if not value:
        return default
    normalized = value.upper()
    for currency in CURRENCIES:
        if normalized == currency.code or value.casefold() in {
            currency.name_en.casefold(),
            currency.name_ar.casefold(),
            currency.symbol.casefold(),
        }:
            return currency.code
    for currency in CURRENCIES:
        if CURRENCY_MARKER_RES[currency.code].fullmatch(value):
            return currency.code
    for currency in CURRENCIES:
        if CURRENCY_MARKER_RES[currency.code].search(value):
            return currency.code
    return default


def currency_from_marker(marker: str | None, default: str = DEFAULT_CURRENCY) -> str:
    return currency_from_text(marker, default=default)


def currency_list() -> list[Currency]:
    return list(CURRENCIES)


def default_accepted_currencies() -> list[str]:
    return list(SUPPORTED_CURRENCY_CODES)


def empty_totals() -> dict[str, float]:
    return {currency.code: 0.0 for currency in CURRENCIES}
