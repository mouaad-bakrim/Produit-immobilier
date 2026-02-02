"""
Schémas Pydantic pour HistoriqueChangement
"""
from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class HistoriqueChangementBase(BaseModel):
    projet_id: int
    ancien_statut: str
    nouveau_statut: str
    motif: Optional[str] = None
    document_path: Optional[str] = None


class HistoriqueChangementCreate(HistoriqueChangementBase):
    pass


class HistoriqueChangementOut(HistoriqueChangementBase):
    id: int
    date_changement: str
    created_at: str

    @classmethod
    def from_orm(cls, obj):
        date_changement = obj.date_changement
        if isinstance(date_changement, datetime):
            date_changement = date_changement.strftime("%Y-%m-%d %H:%M:%S")
        
        created_at = obj.created_at
        if isinstance(created_at, datetime):
            created_at = created_at.strftime("%Y-%m-%d %H:%M:%S")
        
        return cls(
            id=obj.id,  # type: ignore
            projet_id=obj.projet_id,  # type: ignore
            ancien_statut=obj.ancien_statut,  # type: ignore
            nouveau_statut=obj.nouveau_statut,  # type: ignore
            motif=getattr(obj, 'motif', None),
            document_path=getattr(obj, 'document_path', None),
            date_changement=date_changement,  # type: ignore
            created_at=created_at,  # type: ignore
        )

    class Config:
        from_attributes = True
