"""
Service ORM pour HistoriqueChangement - Async
"""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from datetime import datetime
import sys
import os

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from projet.sqlalchemy.models import HistoriqueChangement
from projet.pydantic.historique import HistoriqueChangementOut


async def create_historique_entry(
    db: AsyncSession, 
    projet_id: int,
    ancien_statut: str,
    nouveau_statut: str,
    motif: str | None = None,
    document_path: str | None = None
) -> HistoriqueChangement:
    """Crée une entrée dans l'historique"""
    historique = HistoriqueChangement(
        projet_id=projet_id,
        ancien_statut=ancien_statut,
        nouveau_statut=nouveau_statut,
        motif=motif,
        document_path=document_path,
        date_changement=datetime.now()
    )
    db.add(historique)
    # Ne pas faire commit ici, laisser le service appelant gérer le commit
    await db.flush()
    return historique


async def get_historique_by_projet_id(db: AsyncSession, projet_id: int) -> List[HistoriqueChangementOut]:
    """Récupère tout l'historique d'un projet"""
    result = await db.execute(
        select(HistoriqueChangement)
        .filter(HistoriqueChangement.projet_id == projet_id)
        .order_by(HistoriqueChangement.date_changement.desc())
    )
    historique_entries = result.scalars().all()
    
    return [HistoriqueChangementOut.from_orm(entry) for entry in historique_entries]
