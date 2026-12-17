import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routers import (
    admin,
    auth,
    currencies,
    health,
    listeners,
    logs,
    payments,
    telegram,
    whatsapp,
)
from app.db.session import SessionLocal, engine
from app.services.poller import PollerManager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    manager = PollerManager(SessionLocal)
    app.state.manager = manager
    try:
        await manager.startup()
    except Exception:
        logger.exception("Failed to resume listeners on startup")
    try:
        yield
    finally:
        await manager.shutdown()
        await engine.dispose()


app = FastAPI(title="Qayd API", version="1.0.0", lifespan=lifespan)

cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(currencies.router, prefix="/api")
app.include_router(listeners.router, prefix="/api")
app.include_router(telegram.router, prefix="/api")
app.include_router(logs.router, prefix="/api")
app.include_router(payments.router, prefix="/api")
app.include_router(payments.recent_router, prefix="/api")
app.include_router(whatsapp.router, prefix="/api")
app.include_router(health.router, prefix="/api")


@app.get("/")
async def root():
    return {"name": os.getenv("APP_NAME", "Qayd"), "docs": "/docs"}
