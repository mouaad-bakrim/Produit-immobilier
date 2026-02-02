"""
MinIO - Gestion fichiers pour module Projet
"""
from .minio_orm import upload_document, get_document_url, delete_document
from .minio_api import router

__all__ = ["upload_document", "get_document_url", "delete_document", "router"]
