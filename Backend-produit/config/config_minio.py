"""
MinIO Client - Configuration et gestion des buckets
"""
from minio import Minio
from minio.error import S3Error
from typing import Optional

# Importer config_env
from .config_env import Settings
settings = Settings()

# Client MinIO global
_minio_client: Optional[Minio] = None


def get_minio_client() -> Minio:
    """
    Retourne le client MinIO (singleton)
    """
    global _minio_client
    
    # Recréer le client si l'endpoint a changé (pour éviter les problèmes de cache)
    current_endpoint = settings.MINIO_ENDPOINT
    
    if _minio_client is None or getattr(_minio_client, '_endpoint', None) != current_endpoint:
        _minio_client = Minio(
            current_endpoint,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=settings.MINIO_USE_SSL,
        )
        # Stocker l'endpoint pour vérification future
        _minio_client._endpoint = current_endpoint
    
    return _minio_client


def ensure_bucket_exists(bucket_name: str) -> bool:
    """
    Crée le bucket s'il n'existe pas
    Retourne True si le bucket existe (créé ou déjà existant)
    """
    client = get_minio_client()
    
    try:
        if not client.bucket_exists(bucket_name):
            client.make_bucket(bucket_name)
        return True
    except S3Error as e:
        import logging
        logger = logging.getLogger(__name__)
        logger.error(f"Erreur lors de la création du bucket {bucket_name}: {e}")
        return False


# Nom du bucket principal (fixe)
BUCKET_NAME = "bp-documents"


# Initialiser le bucket principal au démarrage
def init_minio_buckets():
    """
    Initialise les buckets principaux
    """
    ensure_bucket_exists(BUCKET_NAME)
    return BUCKET_NAME
