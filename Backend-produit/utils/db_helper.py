# utils/db_helper.py
import os
from pathlib import Path
import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

# Charge .env depuis le dossier racine du projet (là où se trouve manage.py)
BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR / ".env", override=True)
from urllib.parse import urlparse, unquote

def connect_to_db():
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise RuntimeError("DATABASE_URL is missing in environment/.env")

    u = urlparse(db_url)

    # ex: postgresql://monuser:pass@localhost:5432/fastapi_db
    dbname = u.path.lstrip("/")
    user = unquote(u.username) if u.username else None
    password = unquote(u.password) if u.password else None
    host = u.hostname or "localhost"
    port = u.port or 5432

    try:
        return psycopg2.connect(
            dbname=dbname,
            user=user,
            password=password,
            host=host,
            port=port,
        )
    except Exception as e:
        raise RuntimeError(f"PostgreSQL Connection Error: {e}")

def get_db_cursor(conn):
    return conn.cursor(cursor_factory=RealDictCursor)
