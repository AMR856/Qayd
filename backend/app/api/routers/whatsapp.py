from datetime import date

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.schemas.whatsapp import (
    WhatsAppExportRequest,
    WhatsAppParseResponse,
)
from app.services.ai_parser import AIParser
from app.services.exporter import build_rows_workbook
from app.services.whatsapp import (
    process_whatsapp_export,
    whatsapp_default_columns,
)

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])


@router.post("/parse", response_model=WhatsAppParseResponse)
async def parse_whatsapp(
    user: CurrentUser,
    date_order: str | None = Form(default=None),
    file: UploadFile = File(...),
):
    if date_order not in (None, "dmy", "mdy"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="date_order must be dmy or mdy",
        )
    settings = get_settings()
    max_bytes = settings.whatsapp_max_upload_mb * 1024 * 1024
    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.whatsapp_max_upload_mb} MB",
        )
    text = content.decode("utf-8-sig", errors="replace")
    result = await process_whatsapp_export(
        text,
        ai_parser=AIParser(settings),
        date_order=date_order,
    )
    return WhatsAppParseResponse(
        rows=result.rows,
        columns=result.columns,
        message_count=result.message_count,
        row_count=result.row_count,
        unmatched_messages=result.unmatched_messages,
        date_order=result.date_order,
        date_order_ambiguous=result.date_order_ambiguous,
        total_syp=result.total_syp,
        total_usd=result.total_usd,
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
