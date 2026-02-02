"""
Routes FastAPI pour Projet - Async
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
import sys
import os

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from config.config_postgres import get_db
from projet.pydantic.projet import ProjetCreate, ProjetOut, ProjetUpdate
from projet.pydantic.historique import HistoriqueChangementOut
from projet.sqlalchemy.projet_service import (
    create_projet,
    get_projet_by_id,
    update_projet,
    delete_projet,
    list_projets,
)
from projet.sqlalchemy.historique_service import get_historique_by_projet_id

router = APIRouter(tags=["Projet"])


@router.post("/", response_model=ProjetOut)
async def create_projet_entry(
    projet_data: ProjetCreate,
    db: AsyncSession = Depends(get_db)
):
    """Créer un nouveau projet"""
    projet = await create_projet(db, projet_data)
    return ProjetOut.from_orm(projet)


@router.get("/", response_model=List[ProjetOut])
async def list_all_projets(db: AsyncSession = Depends(get_db)):
    """Liste tous les projets"""
    projets = await list_projets(db)
    return [ProjetOut.from_orm(p) for p in projets]


@router.get("/{projet_id}", response_model=ProjetOut)
async def read_projet(projet_id: int, db: AsyncSession = Depends(get_db)):
    """Récupère un projet par son ID"""
    projet = await get_projet_by_id(db, projet_id)
    return ProjetOut.from_orm(projet)


@router.put("/{projet_id}", response_model=ProjetOut)
async def update_projet_entry(
    projet_id: int,
    updates: ProjetUpdate,
    db: AsyncSession = Depends(get_db)
):
    """Met à jour un projet"""
    projet = await update_projet(db, projet_id, updates)
    return ProjetOut.from_orm(projet)


@router.delete("/{projet_id}", response_model=dict)
async def delete_projet_entry(projet_id: int, db: AsyncSession = Depends(get_db)):
    """Supprime un projet"""
    return await delete_projet(db, projet_id)


@router.get("/{projet_id}/historique", response_model=List[HistoriqueChangementOut])
async def get_projet_historique(projet_id: int, db: AsyncSession = Depends(get_db)):
    """Récupère l'historique complet des changements de statut d'un projet"""
    # Vérifier que le projet existe
    await get_projet_by_id(db, projet_id)
    historique = await get_historique_by_projet_id(db, projet_id)
    return historique
