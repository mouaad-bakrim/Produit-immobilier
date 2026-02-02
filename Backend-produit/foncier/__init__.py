"""
Module Foncier
"""
from foncier.endpoints.crud_api import router as crud_router
from foncier.endpoints.export_excel import router as export_router
from foncier.minio.minio_api import router as minio_router

__all__ = ["crud_router", "export_router", "minio_router"]
