from fastapi import APIRouter

from app.api.deps import CurrentUser
from app.schemas.currency import CurrencyListOut, CurrencyOut
from app.services.currencies import (
    DEFAULT_CURRENCY,
    currency_list,
)

router = APIRouter(prefix="/currencies", tags=["currencies"])


@router.get("", response_model=CurrencyListOut)
async def list_currencies(_user: CurrentUser):
    return CurrencyListOut(
        currencies=[
            CurrencyOut(
                code=currency.code,
                name_en=currency.name_en,
                name_ar=currency.name_ar,
                symbol=currency.symbol,
            )
            for currency in currency_list()
        ],
        default_currency=DEFAULT_CURRENCY,
    )
