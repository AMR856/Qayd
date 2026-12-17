import os
import uuid
from datetime import date

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.api.deps import CurrentUser, SessionDep
from app.core.security import decode_ref
from app.models.listener import BotListener
from app.schemas.whatsapp import (
    WhatsAppExportRequest,
    WhatsAppParseResponse,
)
from app.services.ai_parser import AIParser
from app.services.currencies import (
    DEFAULT_CURRENCY,
    SUPPORTED_CURRENCY_CODES,
    normalize_currency_code,
)
from app.services.exporter import build_rows_workbook
from app.services.whatsapp import (
    process_whatsapp_export,
    whatsapp_default_columns,
)

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])


@router.post("/parse", response_model=WhatsAppParseResponse)
async def parse_whatsapp(
    user: CurrentUser,
    session: SessionDep,
    date_order: str | None = Form(default=None),
    listener_id: str | None = Form(default=None),
    file: UploadFile = File(...),
):
    if date_order not in (None, "dmy", "mdy"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="date_order must be dmy or mdy",
        )
    default_currency = DEFAULT_CURRENCY
    accepted_currencies: list[str] | None = None
    if listener_id:
        try:
            channel_id = uuid.UUID(decode_ref(listener_id))
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid channel id",
            ) from error
        listener = await session.get(BotListener, channel_id)
        if listener is None or listener.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Channel not found",
            )
        default_currency = (
            normalize_currency_code(listener.default_currency) or DEFAULT_CURRENCY
        )
        accepted_currencies = list(
            listener.accepted_currencies or SUPPORTED_CURRENCY_CODES
        )
    max_upload_mb = int(os.getenv("WHATSAPP_MAX_UPLOAD_MB", "40"))
    max_bytes = max_upload_mb * 1024 * 1024
    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {max_upload_mb} MB",
        )
    text = content.decode("utf-8-sig", errors="replace")
    result = await process_whatsapp_export(
        text,
        ai_parser=AIParser(),
        date_order=date_order,
        default_currency=default_currency,
        accepted_currencies=accepted_currencies,
    )
    return WhatsAppParseResponse(
        rows=result.rows,
        columns=result.columns,
        message_count=result.message_count,
        row_count=result.row_count,
        unmatched_messages=result.unmatched_messages,
        date_order=result.date_order,
        date_order_ambiguous=result.date_order_ambiguous,
        totals=result.totals,
        total_syp=result.totals.get("SYP", 0.0),
        total_usd=result.totals.get("USD", 0.0),
        senders=result.senders,
        errors=result.errors,
    )


@router.post("/export.xlsx")
async def export_whatsapp(
    payload: WhatsAppExportRequest,
    user: CurrentUser,
):
    rows = [row.model_dump() for row in payload.rows]
    content = await run_in_threadpool(
        build_rows_workbook, rows, whatsapp_default_columns()
    )
    filename = f"whatsapp-payments-{date.today():%Y%m%d}.xlsx"
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
