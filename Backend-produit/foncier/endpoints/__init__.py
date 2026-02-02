"""
Endpoints - Routes FastAPI pour module Foncier
"""
from foncier.endpoints.crud_api import router as crud_router
from foncier.endpoints.export_excel import router as export_router

__all__ = ["crud_router", "export_router"]
