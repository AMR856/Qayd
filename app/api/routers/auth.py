import os

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select

from app.api.deps import CurrentUser, SessionDep
from app.core.security import create_access_token, verify_password
from app.models.user import User
from app.schemas.auth import LoginRequest, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_auth_cookie(response: Response, user: User) -> None:

    # Set an authentication cookie for the user after successful login
    expire_days = int(os.getenv("ACCESS_TOKEN_EXPIRE_DAYS", "7"))
    cookie_secure = os.getenv("COOKIE_SECURE", "false").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }
    # Create an access token for the user and set it as an HTTP-only cookie in the response
    token = create_access_token(user.id, user.token_version)
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        samesite="lax",
        secure=cookie_secure,
        max_age=expire_days * 24 * 60 * 60,
        path="/",
    )


@router.post("/login", response_model=UserOut)
async def login(payload: LoginRequest, response: Response, session: SessionDep):
    # Validate user credentials and set authentication cookie
    email = payload.email.lower()
    # Query the database for the user with the provided email
    user = await session.scalar(select(User).where(User.email == email))

    # Check if the user exists and if the provided password matches the stored password hash
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password"
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="This account is deactivated"
        )
    _set_auth_cookie(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response):
    # Clear the authentication cookie to log the user out
    response.delete_cookie("access_token", path="/")


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser):
    return user
