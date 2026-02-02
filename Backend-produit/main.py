"""
Main FastAPI Application - Backend Produit Immobilier
"""
import sys
import os
import logging
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware

# Routers "core"
from routers import auth, users, google_auth

# Importer config
from config import settings


# Importer DB / MinIO init
from config.config_postgres import init_db
from config.config_minio import init_minio_buckets

# ⚠️ IMPORTANT: Importer les modèles AVANT init_db() pour que SQLAlchemy les enregistre
from projet.sqlalchemy.models import Projet, HistoriqueChangement  # noqa: F401
from foncier.sqlalchemy.models import Foncier, Acquisition, Echeancier, Parcelle  # noqa: F401

# Importer projet routers
from projet.endpoints.crud_api import router as projet_router
from projet.minio.minio_api import router as projet_minio_router

# Importer foncier routers
from foncier.endpoints.crud_api import router as foncier_crud_router
from foncier.minio.minio_api import router as foncier_minio_router


# -------------------------
# Logging
# -------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


# -------------------------
# Python path (optionnel)
# -------------------------
current_dir = os.path.dirname(os.path.abspath(__file__))
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)


# -------------------------
# FastAPI App
# -------------------------
app = FastAPI(
    title="Business Plan Simulator - Produit Immobilier",
    description="API pour la simulation de business plan immobilier (Nouvelle architecture)",
    version="2.0.0",
)


# -------------------------
# Middlewares
# -------------------------

# ✅ Session middleware (OBLIGATOIRE pour authlib OAuth Google)
app.add_middleware(
    SessionMiddleware,
    secret_key=os.getenv("SECRET_KEY", "change_me"),
    same_site="lax",
    https_only=False,  # True en prod HTTPS
)

# ✅ CORS (adapte selon ton besoin)
cors_origins_env = os.getenv("CORS_ORIGINS", "")
cors_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()] or [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# -------------------------
# Routers (TOUS ICI)
# -------------------------
from routers import admin  # <-- ajoute

app.include_router(admin.router)

# Routers auth
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(google_auth.router)

# Routers Projet
app.include_router(projet_router, prefix="/api/projets", tags=["Projet"])
app.include_router(projet_minio_router, prefix="/api/projets", tags=["MinIO Projet"])

# Routers Foncier
# ⚠️ si tu veux séparer: prefix="/api/foncier"
app.include_router(foncier_crud_router, prefix="/api/projets", tags=["Foncier"])
app.include_router(foncier_minio_router, prefix="/api/projets", tags=["MinIO Foncier"])


# -------------------------
# Routes utilitaires
# -------------------------
@app.get("/api/test")
async def test():
    return {"message": "Backend is running", "status": "ok"}


@app.get("/")
async def root():
    return {
        "message": "Business Plan Simulator API - Produit Immobilier is running 🚀",
        "version": "2.0.0",
        "architecture": "PostgreSQL + MinIO + Async",
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


# -------------------------
# Startup
# -------------------------
@app.on_event("startup")
async def startup_event():
    logger.info("🚀 Démarrage de l'application...")

    # reset db ?
    reset_db = os.getenv("RESET_DB", "false").lower() == "true"
    if reset_db:
        logger.warning("⚠️ RESET_DB=true - Réinitialisation de la base de données...")
        try:
            from config.config_postgres import reset_database
            await reset_database()
            logger.info("✅ Base de données réinitialisée")
        except Exception as e:
            logger.error(f"❌ Erreur lors de la réinitialisation: {e}", exc_info=True)
            raise
    else:
        try:
            await init_db()
            logger.info("✅ Base de données PostgreSQL initialisée")
        except Exception as e:
            logger.error(f"❌ Erreur lors de l'initialisation de la base de données: {e}", exc_info=True)

    # MinIO buckets
    try:
        init_minio_buckets()
        logger.info("✅ Buckets MinIO initialisés")
    except Exception as e:
        logger.error(f"❌ Erreur lors de l'initialisation de MinIO: {e}", exc_info=True)


# -------------------------
# Local run (optionnel)
# -------------------------
if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=int(os.getenv("API_PORT", settings.API_PORT)),
        reload=True if os.getenv("ENVIRONMENT", "development") == "development" else False,
    )
