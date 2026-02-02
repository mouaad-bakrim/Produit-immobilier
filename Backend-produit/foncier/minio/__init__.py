"""
MinIO - Gestion fichiers pour module Foncier
"""
from foncier.minio.minio_orm import upload_document, get_document_url, delete_document
from foncier.minio.minio_api import router

__all__ = ["upload_document", "get_document_url", "delete_document", "router"]
