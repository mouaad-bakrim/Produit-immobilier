"""
Settings - Lecture des variables d'environnement
"""
try:
    from pydantic_settings import BaseSettings
except ImportError:
    # Fallback pour versions plus anciennes de pydantic
    from pydantic import BaseSettings
from typing import List


class Settings(BaseSettings):
    """Configuration depuis variables d'environnement"""
    
    # Database
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 8002
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "fastapi_db"
    
    # MinIO
    MINIO_ENDPOINT: str = "localhost:9005"
    MINIO_EXTERNAL_URL: str = "localhost:9005"  # URL externe accessible depuis le navigateur (IP ou domaine)
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_USE_SSL: bool = False
    MINIO_BUCKET_PREFIX: str = "bp-"
    
    # Application
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000"
    API_PORT: int = 8888
    ENVIRONMENT: str = "development"
    
    @property
    def database_url(self) -> str:
        """URL de connexion PostgreSQL async"""
        return f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
    
    @property
    def cors_origins_list(self) -> List[str]:
        """Liste des origines CORS"""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = True
        extra = "ignore"  # Ignorer les champs supplémentaires dans .env
