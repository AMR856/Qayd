import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import case, func, select

from app.api.deps import CurrentUser, OwnedListener, SessionDep
from app.core.security import (
    encode_ref,
    encrypt_token,
    token_fingerprint,
    token_hint,
)
from app.models.listener import BotListener, ListenerStatus
from app.models.log import ListenerLog, LogKind, LogLevel
from app.models.payment import Payment
from app.schemas.listener import ListenerCreate, ListenerOut, ListenerUpdate
from app.services.currencies import (
    DEFAULT_CURRENCY,
    SUPPORTED_CURRENCY_CODES,
    empty_totals,
    normalize_currency_code,
)
from app.services.poller import ListenerStartError, PollerManager

# Define the API router for listener-related endpoints
router = APIRouter(prefix="/listeners", tags=["listeners"])


# Helper function to map a BotListener database model and its computed
# statistics to the ListenerOut Pydantic response schema
def _to_out(
    listener: BotListener,
    *,
    payment_count: int = 0,
    totals: dict[str, float] | None = None,
    payments_today: int = 0,
    last_payment_at: datetime | None = None,
    last_activity_at: datetime | None = None,
) -> ListenerOut:
    # Return a ListenerOut instance populated with the listener's data and computed statistics
    merged_totals = {**empty_totals(), **(totals or {})}
    default_currency = (
        normalize_currency_code(listener.default_currency) or DEFAULT_CURRENCY
    )
    accepted_currencies = list(
        listener.accepted_currencies or SUPPORTED_CURRENCY_CODES
    )
    return ListenerOut(
        ref=encode_ref(listener.id),
        label=listener.label,
        status=str(listener.status),
        last_error=listener.last_error,
        last_error_at=listener.last_error_at,
        created_at=listener.created_at,
        updated_at=listener.updated_at,
        default_currency=default_currency,
        accepted_currencies=accepted_currencies,
        payment_count=payment_count,
        totals=merged_totals,
        total_value=float(merged_totals.get("SYP", 0.0)),
        total_usd=float(merged_totals.get("USD", 0.0)),
        payments_today=payments_today,
        last_payment_at=last_payment_at,
        last_activity_at=last_activity_at,
    )


# Helper function to query aggregate statistics for a specific listener:
# totals per currency, today's count, latest payment, and latest log timestamp
async def _stats(
    session, listener_id: uuid.UUID
) -> tuple[int, dict[str, float], int, datetime | None, datetime | None]:
    today_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    rows = (
        await session.execute(
            select(
                Payment.currency,
                func.count(Payment.id),
                func.coalesce(func.sum(Payment.value), 0),
                func.coalesce(
                    func.sum(case((Payment.received_at >= today_start, 1), else_=0)), 0
                ),
            )
            .where(Payment.listener_id == listener_id)
            .group_by(Payment.currency)
        )
    ).all()
    totals = empty_totals()
    count = 0
    today = 0
    for currency, currency_count, currency_total, currency_today in rows:
        code = currency or DEFAULT_CURRENCY
        totals[code] = float(currency_total or 0)
        count += int(currency_count or 0)
        today += int(currency_today or 0)
    last_payment = await session.scalar(
        select(func.max(Payment.received_at)).where(Payment.listener_id == listener_id)
    )
    # Query to find the most recent log entry's creation time
    last_activity = await session.scalar(
        select(func.max(ListenerLog.created_at)).where(ListenerLog.listener_id == listener_id)
    )
    return count, totals, today, last_payment, last_activity


# Retrieves the PollerManager instance from the FastAPI application state,
# which manages background polling tasks
def _manager(request: Request) -> PollerManager:
    # Attempt to get the PollerManager from the application state; if not found,
    # raise a 503 Service Unavailable error
    manager = getattr(request.app.state, "manager", None)
    if manager is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Listener manager is not available",
        )
    # Return the PollerManager instance for use in starting/stopping listeners
    return manager


# GET endpoint to retrieve all listeners owned by the authenticated user
@router.get("", response_model=list[ListenerOut])
async def list_listeners(user: CurrentUser, session: SessionDep):
    # Fetch all listeners belonging to the current user, ordered by creation date
    listeners = list(
        (
            # Use a single query to fetch all listeners for the user,
            # ordered by creation date descending
            await session.scalars(
                select(BotListener)  # Select all columns from the BotListener table
                # Filter to only include listeners owned by the current user
                .where(BotListener.user_id == user.id)
                .order_by(BotListener.created_at.desc())
            )
        ).all()
    )
    if not listeners:
        return []

    # Extract the IDs of all retrieved listeners to use in subsequent queries for statistics
    ids = [listener.id for listener in listeners]
    today_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    
    # Batch fetch payment statistics for all retrieved listeners to avoid N+1 query issues
    payment_rows = (
        await session.execute(
            select(
                Payment.listener_id,
                Payment.currency,
                func.count(Payment.id),
                func.coalesce(func.sum(Payment.value), 0),
                func.coalesce(
                    func.sum(case((Payment.received_at >= today_start, 1), else_=0)), 0
                ),
                func.max(Payment.received_at),
            )
            .where(Payment.listener_id.in_(ids))
            .group_by(Payment.listener_id, Payment.currency)
        )
    ).all()
    payments: dict[uuid.UUID, dict[str, object]] = {}
    for listener_id, currency, count, total, today_count, last_payment in payment_rows:
        stats = payments.setdefault(
            listener_id,
            {
                "count": 0,
                "totals": empty_totals(),
                "today": 0,
                "last_payment": None,
            },
        )
        stats["count"] = int(stats["count"]) + int(count or 0)
        totals = stats["totals"]
        code = currency or DEFAULT_CURRENCY
        totals[code] = float(totals.get(code, 0.0)) + float(total or 0)
        stats["today"] = int(stats["today"]) + int(today_count or 0)
        previous = stats["last_payment"]
        if last_payment and (previous is None or last_payment > previous):
            stats["last_payment"] = last_payment
    
    # Batch fetch the last activity timestamp for all retrieved listeners
    log_rows = (
        await session.execute(
            select(ListenerLog.listener_id, func.max(ListenerLog.created_at))
            .where(ListenerLog.listener_id.in_(ids))
            .group_by(ListenerLog.listener_id)
        )
    ).all()
    activity = {row[0]: row[1] for row in log_rows}
    
    # Map the database models and grouped stats into the response schemas
    return [
        _to_out(
            listener,
            payment_count=int(payments.get(listener.id, {}).get("count", 0)),
            totals=payments.get(listener.id, {}).get("totals"),
            payments_today=int(payments.get(listener.id, {}).get("today", 0)),
            last_payment_at=payments.get(listener.id, {}).get("last_payment"),
            last_activity_at=activity.get(listener.id),
        )
        for listener in listeners
    ]


# POST endpoint to create a new listener configuration
@router.post("", response_model=ListenerOut, status_code=status.HTTP_201_CREATED)
async def create_listener(payload: ListenerCreate, user: CurrentUser, session: SessionDep):
    # Hash the token to check if another listener is already using it
    fingerprint = token_fingerprint(payload.bot_token)
    duplicate = await session.scalar(
        select(BotListener.id).where(BotListener.token_fingerprint == fingerprint)
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This bot token is already registered. Telegram allows one poller per token.",
        )
        
    # Create the listener model instance, securely encrypting the bot token
    listener = BotListener(
        user_id=user.id,
        label=payload.label,
        channel_input=payload.channel_input,
        default_currency=payload.default_currency,
        accepted_currencies=list(
            payload.accepted_currencies or SUPPORTED_CURRENCY_CODES
        ),
        token_encrypted=encrypt_token(payload.bot_token),
        token_fingerprint=fingerprint,
        token_hint=token_hint(payload.bot_token),
        status=ListenerStatus.STOPPED,
        parser_state={},
    )
    session.add(listener)
    await session.flush()  # Flush to generate the listener.id
    
    # Record an initial log event for the creation
    session.add(
        ListenerLog(
            listener_id=listener.id,
            kind=LogKind.EVENT,
            level=LogLevel.INFO,
            text="Channel added",
        )
    )
    await session.commit()
    await session.refresh(listener)
    return _to_out(listener)


# GET endpoint to fetch details and statistics for a specific listener owned by the user
@router.get("/{listener_id}", response_model=ListenerOut)
async def get_listener(listener: OwnedListener, session: SessionDep):
    # 'listener' is automatically fetched and verified by the 'OwnedListener' dependency
    count, totals, today, last_payment, activity = await _stats(
        session, listener.id
    )
    return _to_out(
        listener,
        payment_count=count,
        totals=totals,
        payments_today=today,
        last_payment_at=last_payment,
        last_activity_at=activity,
    )


# PATCH endpoint to update specific fields of an existing listener
@router.patch("/{listener_id}", response_model=ListenerOut)
async def update_listener(payload: ListenerUpdate, listener: OwnedListener, session: SessionDep):
    fields = payload.model_fields_set
    currency_fields = {"default_currency", "accepted_currencies"}

    # Prevent modifications while the background task is actively running,
    # except for currency settings which are refreshed on every message.
    if listener.status == ListenerStatus.RUNNING and fields - currency_fields:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Stop tracking before editing it",
        )

    if "default_currency" in fields or "accepted_currencies" in fields:
        if "default_currency" in fields and payload.default_currency is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="default_currency is required",
            )
        if "accepted_currencies" in fields and payload.accepted_currencies is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="accepted_currencies is required",
            )
        new_default = (
            payload.default_currency
            if "default_currency" in fields and payload.default_currency
            else normalize_currency_code(listener.default_currency) or DEFAULT_CURRENCY
        )
        new_accepted = (
            list(payload.accepted_currencies)
            if "accepted_currencies" in fields and payload.accepted_currencies
            else list(listener.accepted_currencies or SUPPORTED_CURRENCY_CODES)
        )
        if new_default not in new_accepted:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="default_currency must be one of accepted_currencies",
            )
        listener.default_currency = new_default
        listener.accepted_currencies = new_accepted

    # Update the display label if provided
    if "label" in fields:
        listener.label = payload.label

    # Update the target channel input
    if "channel_input" in fields and payload.channel_input:
        if payload.channel_input != listener.channel_input:
            listener.channel_input = payload.channel_input
            # Reset all resolved chat data and parser state since the target channel changed
            listener.resolved_chat_id = None
            listener.chat_title = None
            listener.parser_state = {}
            listener.last_error = None
            listener.last_error_at = None
            listener.status = ListenerStatus.STOPPED

    # Update the Telegram bot token
    if "bot_token" in fields and payload.bot_token:
        fingerprint = token_fingerprint(payload.bot_token)
        # Ensure the new token isn't registered to another listener
        duplicate = await session.scalar(
            select(BotListener.id).where(
                BotListener.token_fingerprint == fingerprint,
                BotListener.id != listener.id,
            )
        )
        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This bot token is already registered.",
            )
            
        # Re-encrypt the new token and reset connection-related state
        listener.token_encrypted = encrypt_token(payload.bot_token)
        listener.token_fingerprint = fingerprint
        listener.token_hint = token_hint(payload.bot_token)
        listener.last_update_id = None
        listener.parser_state = {}
        listener.resolved_chat_id = None
        listener.chat_title = None
        listener.bot_username = None
        listener.last_error = None
        listener.last_error_at = None
        listener.status = ListenerStatus.STOPPED

    await session.commit()
    await session.refresh(listener)
    count, totals, today, last_payment, activity = await _stats(
        session, listener.id
    )
    return _to_out(
        listener,
        payment_count=count,
        totals=totals,
        payments_today=today,
        last_payment_at=last_payment,
        last_activity_at=activity,
    )


# DELETE endpoint to remove a listener and all its related data (due to cascade rules)
@router.delete("/{listener_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_listener(listener: OwnedListener, request: Request, session: SessionDep):
    manager = getattr(request.app.state, "manager", None)
    # Safely halt the background poller before deleting the record
    if manager is not None and listener.status == ListenerStatus.RUNNING:
        await manager.stop_listener(listener.id)
        
    await session.delete(listener)
    await session.commit()


# POST endpoint to start the background polling task for a specific listener
@router.post("/{listener_id}/start", response_model=ListenerOut)
async def start_listener(listener: OwnedListener, request: Request, session: SessionDep):
    manager = _manager(request)
    try:
        # Ask the PollerManager to spin up an async task for this listener
        await manager.start_listener(listener.id)
    except ListenerStartError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=error.message
        ) from error
        
    await session.refresh(listener)
    count, totals, today, last_payment, activity = await _stats(
        session, listener.id
    )
    return _to_out(
        listener,
        payment_count=count,
        totals=totals,
        payments_today=today,
        last_payment_at=last_payment,
        last_activity_at=activity,
    )


# POST endpoint to halt the background polling task for a specific listener
@router.post("/{listener_id}/stop", response_model=ListenerOut)
async def stop_listener(listener: OwnedListener, request: Request, session: SessionDep):
    manager = _manager(request)
    # Ask the PollerManager to cancel the running async task
    await manager.stop_listener(listener.id)
    
    await session.refresh(listener)
    count, totals, today, last_payment, activity = await _stats(
        session, listener.id
    )
    return _to_out(
        listener,
        payment_count=count,
        totals=totals,
        payments_today=today,
        last_payment_at=last_payment,
        last_activity_at=activity,
    )