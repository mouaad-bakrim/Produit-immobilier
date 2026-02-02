"""
Service ORM pour Parcelle - Async
"""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import HTTPException
from typing import List
import sys
import os

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from foncier.sqlalchemy.models import Parcelle


async def get_parcelle_by_id(db: AsyncSession, parcelle_id: int) -> Parcelle:
    """Récupère une parcelle par son ID"""
    result = await db.execute(select(Parcelle).filter(Parcelle.id == parcelle_id))
    parcelle = result.scalar_one_or_none()
    if not parcelle:
        raise HTTPException(status_code=404, detail="Parcelle non trouvée.")
    return parcelle


async def get_parcelles_by_foncier_id(db: AsyncSession, foncier_id: int) -> List[Parcelle]:
    """Récupère toutes les parcelles d'un foncier"""
    result = await db.execute(select(Parcelle).filter(Parcelle.foncier_id == foncier_id))
    parcelles = result.scalars().all()
    return list(parcelles)
