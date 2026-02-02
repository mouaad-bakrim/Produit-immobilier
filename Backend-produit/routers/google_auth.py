from __future__ import annotations

import os
from datetime import timedelta
from functools import lru_cache
from typing import Annotated
from urllib.parse import quote

from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse

from utils.config import Settings
from utils.db_helper import connect_to_db, get_db_cursor
from .auth import create_access_token

router = APIRouter(tags=["Google OAuth"])

# ---------- Settings ----------
@lru_cache
def get_settings():
    return Settings()

def _frontend_url() -> str:
    return os.getenv("FRONTEND_URL", "http://localhost:3000")

# ---------- OAuth ----------
oauth = OAuth()
oauth.register(
    name="google",
    client_id=os.getenv("GOOGLE_CLIENT_ID"),
    client_secret=os.getenv("GOOGLE_CLIENT_SECRET"),
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": "openid email profile"},
)

# ---------- Redirect helpers ----------
def _redirect_login(error: str, next_path: str = "/") -> RedirectResponse:
    return RedirectResponse(
        url=f"{_frontend_url()}/login?error={quote(error)}&next={quote(next_path or '/')}",
        status_code=302,
    )

def _redirect_pending() -> RedirectResponse:
    return RedirectResponse(url=f"{_frontend_url()}/pending", status_code=302)

def _parse_state(state: str | None):
    """
    state format: "login::/path" OR "signup::/pending"
    """
    if not state:
        return ("login", "/")
    if "::" not in state:
        return ("login", state)
    flow, next_path = state.split("::", 1)
    flow = flow if flow in ("login", "signup") else "login"
    return (flow, next_path or "/")

def _redirect_auth_callback(
    token: str,
    next_path: str,
    settings: Settings,
) -> RedirectResponse:
    """
    ✅ Set cookie HttpOnly ثم redirect للفرونت
    """
    resp = RedirectResponse(
        url=f"{_frontend_url()}/auth/callback?next={quote(next_path or '/')}",
        status_code=302,
    )

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    resp.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        samesite="lax",
        secure=False,  # True في prod HTTPS
        path="/",
        max_age=int(access_token_expires.total_seconds()),
    )
    return resp

# ---------- Routes ----------
@router.get("/auth/google/login")
async def google_login(request: Request):
    next_path = request.query_params.get("next", "/")
    state = f"login::{next_path}"
    return await oauth.google.authorize_redirect(
        request,
        os.getenv("GOOGLE_REDIRECT_URI"),
        state=state,
    )

@router.get("/auth/google/signup")
async def google_signup(request: Request):
    state = "signup::/pending"
    return await oauth.google.authorize_redirect(
        request,
        os.getenv("GOOGLE_REDIRECT_URI"),
        state=state,
    )

@router.get("/auth/google/callback")
async def google_callback(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
):
    token = await oauth.google.authorize_access_token(request)
    user_info = token.get("userinfo") or {}

    email = user_info.get("email")
    full_name = user_info.get("name") or ""

    state = request.query_params.get("state")
    flow, next_path = _parse_state(state)

    if not email:
        return _redirect_login("google_email_not_found", next_path="/")

    conn = connect_to_db()
    cursor = get_db_cursor(conn)

    try:
        cursor.execute(
            "SELECT id, email, full_name, status, role FROM public.users WHERE email=%s",
            (email,),
        )
        user = cursor.fetchone()  # حسب db_helper ديالك: dict ولا tuple

        # ---------- SIGNUP ----------
        if flow == "signup":
            if not user:
                cursor.execute(
                    """
                    INSERT INTO public.users (username, email, full_name, status, role)
                    VALUES (%s, %s, %s, 'PENDING', 'user')
                    ON CONFLICT (email) DO NOTHING
                    """,
                    (email, email, full_name),
                )
                conn.commit()
                return _redirect_pending()

            # إذا كان موجود و ACTIVE → دخلو
            status = (user.get("status") or "").upper() if isinstance(user, dict) else str(user[3]).upper()
            if status == "ACTIVE":
                access_token = create_access_token(
                    settings,
                    {"sub": email},
                    timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
                )
                return _redirect_auth_callback(access_token, "/", settings)

            return _redirect_pending()

        # ---------- LOGIN ----------
        if not user:
            return _redirect_login("no_account", next_path=next_path)

        status = (user.get("status") or "").upper() if isinstance(user, dict) else str(user[3]).upper()

        if status != "ACTIVE":
            if status == "PENDING":
                return _redirect_pending()
            return _redirect_login("not_approved", next_path=next_path)

        access_token = create_access_token(
            settings,
            {"sub": email},
            timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        )
        return _redirect_auth_callback(access_token, next_path, settings)

    finally:
        cursor.close()
        conn.close()
