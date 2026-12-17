from pydantic import BaseModel


class CurrencyOut(BaseModel):
    code: str
    name_en: str
    name_ar: str
    symbol: str


class CurrencyListOut(BaseModel):
    currencies: list[CurrencyOut]
    default_currency: str
