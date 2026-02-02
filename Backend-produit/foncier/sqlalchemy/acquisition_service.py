"""
Service ORM pour Acquisition - Async
"""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import HTTPException
import sys
import os

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from foncier.sqlalchemy.models import Acquisition


async def get_acquisition_by_id(db: AsyncSession, acquisition_id: int) -> Acquisition:
    """Récupère une acquisition par son ID"""
    result = await db.execute(select(Acquisition).filter(Acquisition.id == acquisition_id))
    acquisition = result.scalar_one_or_none()
    if not acquisition:
        raise HTTPException(status_code=404, detail="Acquisition non trouvée.")
    return acquisition


async def get_acquisition_by_foncier_id(db: AsyncSession, foncier_id: int) -> Acquisition | None:
    """Récupère l'acquisition d'un foncier"""
    result = await db.execute(select(Acquisition).filter(Acquisition.foncier_id == foncier_id))
    return result.scalar_one_or_none()
