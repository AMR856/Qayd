from fastapi import APIRouter
from sqlalchemy import text

from app.api.deps import SessionDep

router = APIRouter(tags=["health"])

# Health check endpoint to verify that the application is running and can connect to the database.
@router.get("/health")
async def health(session: SessionDep):
    """
    Health check endpoint to verify that the application is running and can connect to the database.
    """
    await session.execute(text("SELECT 1"))
    return {"status": "ok"}
