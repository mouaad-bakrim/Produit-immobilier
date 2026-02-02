"""
MinIO ORM - Gestion fichiers MinIO pour module Foncier
"""
from minio.error import S3Error
import os
from typing import Optional
from datetime import datetime

# Importer depuis config_minio
from config.config_minio import get_minio_client, ensure_bucket_exists, BUCKET_NAME

MODULE_PREFIX = "Foncier"  # Dossier dans le bucket


def _get_object_name(
    projet_name: str,
    foncier_id: int,
    document_type: str,
    filename: str,
    parcel_number: Optional[int] = None
) -> str:
    """Créer un nom unique pour le fichier dans MinIO"""
    timestamp = int(datetime.now().timestamp() * 1000)  # Millisecondes
    
    name_without_pdf = os.path.splitext(filename)[0]
    extension = os.path.splitext(filename)[1]  # .pdf

    fusionned_name = f"{name_without_pdf}_{timestamp}{extension}"
    
    # Structure: projet_name/Foncier/{document_type}/filename.pdf
    # Pour property_certificate: projet_name/Foncier/parcel_{parcel_number}/filename.pdf
    if document_type == "property_certificate" and parcel_number:
        return f"{projet_name}/{MODULE_PREFIX}/parcel_{parcel_number}/{fusionned_name}"
    else:
        return f"{projet_name}/{MODULE_PREFIX}/{document_type}/{fusionned_name}"


def upload_document(
    projet_name: str,
    foncier_id: int,
    document_type: str,
    file_content: bytes,
    original_filename: str,
    parcel_number: Optional[int] = None
) -> dict:
    """
    Upload un document vers MinIO
    Retourne: {document_path, original_filename}
    """
    client = get_minio_client()
    
    # S'assurer que le bucket existe
    ensure_bucket_exists(BUCKET_NAME)
    
    # Générer le nom de l'objet
    object_name = _get_object_name(projet_name, foncier_id, document_type, original_filename, parcel_number)
    
    try:
        # Upload vers MinIO
        from io import BytesIO
        file_stream = BytesIO(file_content)
        file_size = len(file_content)
        
        client.put_object(
            BUCKET_NAME,
            object_name,
            file_stream,
            length=file_size,
            content_type="application/pdf"
        )
        
        # Retourner le chemin (format: bucket/object_name)
        document_path = f"{BUCKET_NAME}/{object_name}"
        
        return {
            "document_path": document_path,
            "original_filename": original_filename
        }
    except S3Error as e:
        raise Exception(f"Erreur lors de l'upload vers MinIO: {e}")


def get_document_url(document_path: str, expires_in_seconds: int = 3600) -> Optional[str]:
    """
    Génère une URL signée pour accéder au document
    Utilise l'endpoint externe pour générer l'URL signée afin que le navigateur puisse y accéder
    """
    if not document_path:
        return None
    
    try:
        # Format: bucket/object_name
        parts = document_path.split("/", 1)
        if len(parts) != 2:
            return None
        
        bucket, object_name = parts
        
        # Importer settings pour obtenir l'endpoint externe
        from config.config_env import Settings
        settings = Settings()
        
        # Obtenir l'endpoint externe (accessible depuis le navigateur)
        external_endpoint = os.getenv("MINIO_EXTERNAL_URL", settings.MINIO_EXTERNAL_URL)
        
        # Créer un client MinIO temporaire avec l'endpoint externe pour générer l'URL signée
        # Cela garantit que la signature est calculée avec le bon endpoint
        from minio import Minio
        external_client = Minio(
            external_endpoint,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=settings.MINIO_USE_SSL,
        )
        
        from datetime import timedelta
        url = external_client.presigned_get_object(
            bucket,
            object_name,
            expires=timedelta(seconds=expires_in_seconds)
        )
        
        return url
    except Exception as e:
        print(f"Erreur lors de la génération de l'URL: {e}")
        import traceback
        traceback.print_exc()
        return None


def delete_document(document_path: str) -> bool:
    """
    Supprime un document de MinIO
    """
    if not document_path:
        return False
    
    try:
        parts = document_path.split("/", 1)
        if len(parts) != 2:
            return False
        
        bucket, object_name = parts
        client = get_minio_client()
        client.remove_object(bucket, object_name)
        return True
    except Exception as e:
        print(f"Erreur lors de la suppression: {e}")
        return False


def list_documents_in_folder(
    projet_name: str,
    document_type: str,
    parcel_number: Optional[int] = None
) -> list:
    """
    Liste tous les documents dans un dossier MinIO
    Retourne une liste de {document_path, original_filename}
    """
    try:
        client = get_minio_client()
        
        # Construire le préfixe du dossier selon le nouveau format
        if document_type == "property_certificate" and parcel_number:
            # Pour les certificats de parcelle: projet_name/Foncier/parcel_{parcel_number}/
            folder_prefix = f"{projet_name}/{MODULE_PREFIX}/parcel_{parcel_number}/"
        else:
            # Pour les autres documents: projet_name/Foncier/{document_type}/
            folder_prefix = f"{projet_name}/{MODULE_PREFIX}/{document_type}/"
        
        # Lister les objets dans ce dossier
        objects = client.list_objects(BUCKET_NAME, prefix=folder_prefix, recursive=True)
        
        documents = []
        for obj in objects:
            if obj.object_name.endswith('.pdf'):
                # Construire le document_path au format bucket/object_name
                document_path = f"{BUCKET_NAME}/{obj.object_name}"
                
                # Extraire le nom de fichier original (sans le timestamp)
                # Format: nom_original_timestamp.pdf
                filename = obj.object_name.split('/')[-1]
                # Essayer d'extraire le nom original (tout avant le dernier _timestamp)
                # Pour simplifier, on garde le nom complet
                original_filename = filename
                
                documents.append({
                    "document_path": document_path,
                    "original_filename": original_filename
                })
        
        return documents
    except Exception as e:
        print(f"Erreur lors de la liste des documents: {e}")
        import traceback
        traceback.print_exc()
        return []
