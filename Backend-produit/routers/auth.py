import jwt
import smtplib
from typing import Annotated, Optional
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from functools import lru_cache
import os
from fastapi import Depends, HTTPException, status, APIRouter, Request, Response
from fastapi.security import OAuth2PasswordRequestForm
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, field_validator
from jwt.exceptions import InvalidTokenError

from utils.schema import Token
from utils.config import Settings
from utils.db_helper import connect_to_db, get_db_cursor
from utils.magic_link import hash_token

router = APIRouter(prefix="/auth", tags=["Auth"])

@lru_cache
def get_settings():
    return Settings()

pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

# ---------- Schemas ----------
class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class ResetPasswordRequest(BaseModel):
    email: EmailStr
    new_password: str

    @field_validator("new_password")
    @classmethod
    def password_max_len(cls, v: str):
        if len(v.encode("utf-8")) > 72:
            raise ValueError("Mot de passe trop long (max 72 bytes).")
        return v

class ConsumeMagicLink(BaseModel):
    token: str

# ---------- Utils ----------
def get_user(email: str):
    conn = connect_to_db()
    cursor = get_db_cursor(conn)
    try:
        cursor.execute("SELECT * FROM public.users WHERE email = %s;", (email,))
        return cursor.fetchone()
    finally:
        cursor.close()
        conn.close()

def verify_password(plain_password: str, hashed_password: str) -> bool:
    if len(plain_password.encode("utf-8")) > 72:
        return False
    return pwd_context.verify(plain_password, hashed_password)

def authenticate_user(email: str, password: str):
    user = get_user(email)
    if not user or not user.get("hashed_password"):
        return False
    if not verify_password(password, user["hashed_password"]):
        return False
    return user

def create_access_token(settings: Settings, data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=15))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)

def extract_bearer_token(request: Request) -> Optional[str]:
    auth = request.headers.get("authorization")  # lowercase safe
    if not auth:
        return None
    parts = auth.split()
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1]
    return None

# ---------- Dependency (works with Bearer OR cookie) ----------
async def get_current_user(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token = extract_bearer_token(request) or request.cookies.get("access_token")
    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str | None = payload.get("sub")
        if not email:
            raise credentials_exception

        user = get_user(email)
        if not user:
            raise credentials_exception
        return user

    except InvalidTokenError:
        raise credentials_exception

# ---------- Routes ----------
@router.post("/token", response_model=Token)
async def login_token(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    settings: Annotated[Settings, Depends(get_settings)]
):
    user = authenticate_user(form_data.username, form_data.password)
    if not user:
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(settings, {"sub": user["email"]}, access_token_expires)
    return {"access_token": access_token, "token_type": "bearer"}
from fastapi import Request

@router.get("/session")
async def session(current_user: Annotated[dict, Depends(get_current_user)]):
    return {"user": current_user}



@router.get("/me")
async def me(current_user: Annotated[dict, Depends(get_current_user)]):
    return current_user

@router.post("/login")
async def login_json(
    payload: LoginRequest,
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)]
):
    user = authenticate_user(payload.email, payload.password)
    if not user:
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(settings, {"sub": user["email"]}, access_token_expires)

    # ✅ cookie (optional) + also return token for frontend
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=False,  # True in HTTPS prod
        path="/",
    )
    from fastapi import Request



    return {"access_token": access_token, "user": user}
def _frontend_url() -> str:
    return os.getenv("FRONTEND_URL", "http://localhost:3000")
def _send_reset_email(settings: Settings, to_email: str, reset_link: str):
    host = os.getenv("SMTP_HOST")
    port = int(os.getenv("SMTP_PORT", "465"))
    user = os.getenv("SMTP_USERNAME")
    password = os.getenv("SMTP_PASSWORD")
    sender = os.getenv("SMTP_FROM", user)

    if not host or not user or not password:
        print("⚠️ SMTP not configured")
        print("RESET LINK (DEV):", reset_link)
        return

    msg = EmailMessage()
    msg["Subject"] = "Réinitialisation de mot de passe"
    msg["From"] = sender
    msg["To"] = to_email
    msg.set_content(
        f"Bonjour,\n\n"
        f"Pour réinitialiser votre mot de passe, cliquez sur ce lien :\n\n"
        f"{reset_link}\n\n"
        f"Ce lien expirera dans 30 minutes."
    )

    with smtplib.SMTP_SSL(host, port) as server:
        server.login(user, password)
        server.send_message(msg)

def _new_reset_token() -> str:
    # token عشوائي قوي
    import secrets
    return secrets.token_urlsafe(32)
@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    settings: Annotated[Settings, Depends(get_settings)],
):
    email = payload.email.lower().strip()

    conn = connect_to_db()
    cursor = get_db_cursor(conn)

    try:
        cursor.execute(
            "SELECT id, email, status, hashed_password FROM public.users WHERE email=%s",
            (email,),
        )
        user = cursor.fetchone()

        if not user:
            raise HTTPException(status_code=404, detail="EMAIL_NOT_FOUND")

        status_db = (user.get("status") if isinstance(user, dict) else user[2]) or ""
        status_db = str(status_db).upper()

        if status_db != "ACTIVE":
            raise HTTPException(status_code=403, detail="EMAIL_NOT_ACTIVE")

        # إذا بغيتي تمنع reset للي كيدخل غير Google (ما عندوش password)
        hashed_pwd = user.get("hashed_password") if isinstance(user, dict) else user[3]
        if not hashed_pwd:
            raise HTTPException(status_code=400, detail="NO_PASSWORD_SET")

        # create token & store hash
        token_plain = _new_reset_token()
        token_h = hash_token(token_plain)

        expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)

        cursor.execute(
            """
            INSERT INTO public.password_resets (email, token_hash, expires_at, used)
            VALUES (%s, %s, %s, false)
            """,
            (email, token_h, expires_at),
        )
        conn.commit()

        reset_link = f"{_frontend_url()}/reset-password?token={token_plain}"
        _send_reset_email(settings, email, reset_link)

        return {"ok": True, "message": "RESET_EMAIL_SENT"}

    finally:
        cursor.close()
        conn.close()
class ResetPasswordByTokenRequest(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def password_max_len(cls, v: str):
        if len(v.encode("utf-8")) > 72:
            raise ValueError("Mot de passe trop long (max 72 bytes).")
        if len(v) < 8:
            raise ValueError("Mot de passe trop court (min 8).")
        return v


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordByTokenRequest,
    settings: Annotated[Settings, Depends(get_settings)],
):
    token_plain = payload.token.strip()
    token_h = hash_token(token_plain)

    conn = connect_to_db()
    cursor = get_db_cursor(conn)

    try:
        cursor.execute(
            """
            SELECT id, email, expires_at, used
            FROM public.password_resets
            WHERE token_hash=%s
            """,
            (token_h,),
        )
        row = cursor.fetchone()

        if not row:
            raise HTTPException(status_code=400, detail="INVALID_TOKEN")

        email = row.get("email") if isinstance(row, dict) else row[1]
        expires_at = row.get("expires_at") if isinstance(row, dict) else row[2]
        used = row.get("used") if isinstance(row, dict) else row[3]

        if used:
            raise HTTPException(status_code=400, detail="TOKEN_ALREADY_USED")

        # expires_at ممكن تكون naive حسب driver، نحاولو نقارن بشكل آمن
        now = datetime.now(timezone.utc)
        if isinstance(expires_at, datetime):
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < now:
            raise HTTPException(status_code=400, detail="TOKEN_EXPIRED")

        # تحقق user + status
        cursor.execute(
            "SELECT status FROM public.users WHERE email=%s",
            (email,),
        )
        u = cursor.fetchone()
        if not u:
            raise HTTPException(status_code=404, detail="EMAIL_NOT_FOUND")

        status_db = (u.get("status") if isinstance(u, dict) else u[0]) or ""
        if str(status_db).upper() != "ACTIVE":
            raise HTTPException(status_code=403, detail="EMAIL_NOT_ACTIVE")

        # hash new password
        new_hash = pwd_context.hash(payload.new_password)

        cursor.execute(
            "UPDATE public.users SET hashed_password=%s WHERE email=%s",
            (new_hash, email),
        )
        cursor.execute(
            "UPDATE public.password_resets SET used=true WHERE token_hash=%s",
            (token_h,),
        )
        conn.commit()

        return {"ok": True, "message": "PASSWORD_UPDATED"}

    finally:
        cursor.close()
        conn.close()
@router.get("/test-email")
def test_email(settings: Annotated[Settings, Depends(get_settings)]):
    _send_reset_email(settings, "bakrim2mo@gmail.com", "http://test-link")
    return {"ok": True}
