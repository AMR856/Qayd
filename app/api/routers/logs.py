from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import OwnedListener, SessionDep
from app.core.security import decode_ref, encode_ref
from app.models.listener import BotListener
from app.models.log import ListenerLog, LogKind, LogLevel
from app.models.payment import Payment
from app.schemas.log import (
    LogDeleteRequest,
    LogDeleteResult,
    LogDetailOut,
    LogOut,
    LogPage,
)
from app.schemas.payment import PaymentOut

router = APIRouter(prefix="/listeners", tags=["logs"])


def _log_out(row: ListenerLog) -> LogOut:
    return LogOut(
        ref=encode_ref(row.id),
        kind=str(row.kind),
        level=str(row.level),
        text=row.text,
        edited_at=row.edited_at,
        parsed_count=row.parsed_count,
        created_at=row.created_at,
    )


def _decode_log_ref(log_ref: str) -> int:
    try:
        return int(decode_ref(log_ref))
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Log not found"
        ) from error


@router.get("/{listener_id}/logs", response_model=LogPage)
async def get_logs(
    listener: OwnedListener,
    session: SessionDep,
    before: str | None = None,
    limit: int = Query(default=100, ge=1, le=200),
    level: Literal["info", "warning", "error"] | None = None,
    kind: Literal["message", "event"] | None = None,
):
    query = select(ListenerLog).where(ListenerLog.listener_id == listener.id)
    if before is not None:
        try:
            before_id = int(decode_ref(before))
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid cursor"
            ) from error
        query = query.where(ListenerLog.id < before_id)
    if level is not None:
        query = query.where(ListenerLog.level == level)
    if kind is not None:
        query = query.where(ListenerLog.kind == kind)
    rows = list(
        (await session.scalars(query.order_by(ListenerLog.id.desc()).limit(limit + 1))).all()
    )
    has_more = len(rows) > limit
    rows = rows[:limit]
    items = [_log_out(row) for row in rows]
    return LogPage(
        items=items,
        next_before=encode_ref(rows[-1].id) if has_more and rows else None,
    )


@router.get("/{listener_id}/logs/{log_ref}", response_model=LogDetailOut)
async def get_log_detail(
    log_ref: str,
    listener: OwnedListener,
    session: SessionDep,
):
    log = await session.get(ListenerLog, _decode_log_ref(log_ref))
    if log is None or log.listener_id != listener.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Log not found")

    payments: list[PaymentOut] = []
    query = select(Payment).where(Payment.listener_id == listener.id)
    if log.message_id is not None:
        query = query.where(Payment.message_id == log.message_id)
    elif log.update_id is not None:
        query = query.where(Payment.update_id == log.update_id)
    else:
        query = None
    if query is not None:
        rows = list(
            (await session.scalars(query.order_by(Payment.item_index, Payment.id))).all()
        )
        payments = [
            PaymentOut(
                value=float(row.value),
                currency=row.currency or "SYP",
                kind=row.kind or "payment",
                name=row.name,
                description=row.description,
                month=row.month,
                source=row.source,
                received_at=row.received_at,
                message_date=row.message_date,
            )
            for row in rows
        ]

    base = _log_out(log)
    return LogDetailOut(**base.model_dump(), payments=payments)


async def _delete_log_rows(
    session: AsyncSession,
    listener: BotListener,
    rows: list[ListenerLog],
    *,
    summarize: bool,
) -> int:
    message_count = sum(1 for row in rows if row.kind == LogKind.MESSAGE)
    message_ids = {
        row.message_id
        for row in rows
        if row.kind == LogKind.MESSAGE and row.message_id is not None
    }
    update_ids = {
        row.update_id
        for row in rows
        if row.kind == LogKind.MESSAGE and row.message_id is None and row.update_id is not None
    }

    for column, values in (
        (Payment.message_id, message_ids),
        (Payment.update_id, update_ids),
    ):
        items = list(values)
        for start in range(0, len(items), 500):
            await session.execute(
                delete(Payment).where(
                    Payment.listener_id == listener.id,
                    column.in_(items[start : start + 500]),
                )
            )

    for row in rows:
        await session.delete(row)

    if summarize and message_count:
        text = (
            "Message removed from the app"
            if message_count == 1
            else f"{message_count} messages removed from the app"
        )
        session.add(
            ListenerLog(
                listener_id=listener.id,
                kind=LogKind.EVENT,
                level=LogLevel.INFO,
                text=text,
            )
        )

    return len(rows)


@router.post("/{listener_id}/logs/bulk-delete", response_model=LogDeleteResult)
async def bulk_delete_logs(
    payload: LogDeleteRequest,
    listener: OwnedListener,
    session: SessionDep,
):
    ids: set[int] = set()
    for ref in payload.refs:
        try:
            ids.add(int(decode_ref(ref)))
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid log reference",
            ) from error
    rows = list(
        (
            await session.scalars(
                select(ListenerLog).where(
                    ListenerLog.listener_id == listener.id,
                    ListenerLog.id.in_(ids),
                )
            )
        ).all()
    )
    deleted = await _delete_log_rows(session, listener, rows, summarize=True)
    await session.commit()
    return LogDeleteResult(deleted=deleted)


@router.delete("/{listener_id}/logs", response_model=LogDeleteResult)
async def clear_logs(
    listener: OwnedListener,
    session: SessionDep,
    kind: Literal["message", "event"] | None = None,
):
    query = select(ListenerLog).where(ListenerLog.listener_id == listener.id)
    if kind is not None:
        query = query.where(ListenerLog.kind == kind)
    rows = list((await session.scalars(query)).all())
    deleted = await _delete_log_rows(
        session,
        listener,
        rows,
        summarize=kind == "message",
    )
    await session.commit()
    return LogDeleteResult(deleted=deleted)


@router.delete("/{listener_id}/logs/{log_ref}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_log(
    log_ref: str,
    listener: OwnedListener,
    session: SessionDep,
):
    log = await session.get(ListenerLog, _decode_log_ref(log_ref))
    if log is None or log.listener_id != listener.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Log not found")

    await _delete_log_rows(session, listener, [log], summarize=True)
    await session.commit()
