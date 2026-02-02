from typing import Annotated, Optional, List
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel, EmailStr
from utils.db_helper import connect_to_db, get_db_cursor
from routers.auth import get_current_user  # <-- tu l'as déjà
from utils.config import Settings
from functools import lru_cache
import smtplib
from email.message import EmailMessage

router = APIRouter(prefix="/admin", tags=["Admin"])


@lru_cache
def get_settings():
    return Settings()


# ---------- Email helpers ----------
def send_account_accepted_email(email_to: str, full_name: Optional[str], settings: Settings) -> bool:
    msg = EmailMessage()
    msg["Subject"] = "✅ Votre compte a été accepté"
    msg["From"] = settings.SMTP_FROM
    msg["To"] = email_to

    name = full_name or "Bonjour"
    login_link = f"{settings.FRONTEND_URL}/login"

    msg.set_content(
        f"{name},\n\n"
        "Votre compte a été accepté par l’administrateur.\n"
        f"Vous pouvez maintenant vous connecter : {login_link}\n\n"
        "Merci."
    )

    try:
        # ✅ SMTP normal (STARTTLS)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as smtp:
            smtp.ehlo()
            smtp.starttls()
            smtp.ehlo()
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            smtp.send_message(msg)
        return True
    except Exception as e:
        print(f"SMTP error: {e}")
        return False



# ---------- Security ----------
def require_superadmin(user: dict):
    # ton tableau a is_superadmin boolean + role
    if not user:
        raise HTTPException(status_code=401, detail="Unauthorized")
    if not user.get("is_superadmin") and user.get("role") != "superadmin":
        raise HTTPException(status_code=403, detail="Forbidden (admin only)")


# ---------- Schemas ----------
class AdminUserOut(BaseModel):
    id: int
    email: EmailStr
    username: Optional[str] = None
    full_name: Optional[str] = None
    status: str
    role: Optional[str] = None
    is_superadmin: Optional[bool] = False
    created_at: Optional[datetime] = None
    approved_at: Optional[datetime] = None


class AdminActionResponse(BaseModel):
    ok: bool
    message: str


# ---------- Routes ----------
@router.get("/users", response_model=List[AdminUserOut])
def list_users(
    current_user: Annotated[dict, Depends(get_current_user)],
    status_filter: str = Query("PENDING", pattern="^(PENDING|ACTIVE|REJECTED|pending|active|rejected)$"),
):
    require_superadmin(current_user)

    conn = connect_to_db()
    cursor = get_db_cursor(conn)
    try:
        cursor.execute("""
            SELECT id, email, username, full_name, status, role, is_superadmin, created_at, approved_at
            FROM public.users
            WHERE UPPER(status) = UPPER(%s)
            ORDER BY created_at DESC NULLS LAST, id DESC
        """, (status_filter,))
        rows = cursor.fetchall() or []
        return rows
    finally:
        cursor.close()
        conn.close()


@router.post("/users/{user_id}/accept", response_model=AdminActionResponse)
def accept_user(
    user_id: int,
    current_user: Annotated[dict, Depends(get_current_user)],
    settings: Annotated[Settings, Depends(get_settings)],
):
    require_superadmin(current_user)

    conn = connect_to_db()
    cursor = get_db_cursor(conn)
    try:
        cursor.execute("""
            UPDATE public.users
            SET status = 'ACTIVE',
                approved_at = NOW()
            WHERE id = %s
            RETURNING id, email, full_name, status
        """, (user_id,))
        row = cursor.fetchone()
        if not row:
            conn.rollback()
            raise HTTPException(status_code=404, detail="User not found")

        conn.commit()

        # send email
        send_account_accepted_email(row["email"], row.get("full_name"), settings)

        return {"ok": True, "message": f"User {row['email']} accepted"}
    except:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.post("/users/{user_id}/reject", response_model=AdminActionResponse)
def reject_user(
    user_id: int,
    current_user: Annotated[dict, Depends(get_current_user)],
):
    require_superadmin(current_user)

    conn = connect_to_db()
    cursor = get_db_cursor(conn)
    try:
        cursor.execute("""
            UPDATE public.users
            SET status = 'REJECTED'
            WHERE id = %s
            RETURNING id, email, status
        """, (user_id,))
        row = cursor.fetchone()
        if not row:
            conn.rollback()
            raise HTTPException(status_code=404, detail="User not found")

        conn.commit()
        return {"ok": True, "message": f"User {row['email']} rejected"}
    except:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
