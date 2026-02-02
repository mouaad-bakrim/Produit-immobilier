"""
Schémas Pydantic pour Projet
"""
from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class ProjetBase(BaseModel):
    nom: str
    statut: str | None = None


class ProjetCreate(ProjetBase):
    # Rendre nom optionnel pour permettre la génération automatique
    nom: Optional[str] = None
    # Champs pour la création d'opportunité
    quartier: Optional[str] = None
    type_developpement: Optional[str] = None  # "gh" ou "lot"
    superficie: Optional[float] = None
    unite_superficie: Optional[str] = None  # "m2" ou "hec"


class ProjetUpdate(BaseModel):
    nom: str | None = None
    statut: str | None = None
    # Champs pour la mise à jour complète du projet
    quartier: Optional[str] = None
    type_developpement: Optional[str] = None  # "gh" ou "lot"
    superficie: Optional[float] = None
    unite_superficie: Optional[str] = None  # "m2" ou "hec"
    # Champs pour le changement de statut
    motif: Optional[str] = None
    document_path: Optional[str] = None
    # Champs "retenu" - seront stockés dans historique.motif (acceptés pour compatibilité frontend)
    vendeur: Optional[str] = None
    intermediaire: Optional[str] = None
    negociateur: Optional[str] = None
    statut_disponibilite: Optional[str] = None


class ProjetOut(ProjetBase):
    id: int
    created_at: str
    quartier: Optional[str] = None
    type_developpement: Optional[str] = None
    superficie: Optional[float] = None
    unite_superficie: Optional[str] = None
    # KPIs toujours affichés à 0 (seront dans une autre table plus tard)
    tri_net_projet: Optional[float] = 0.0
    tri_net_actionnaires: Optional[float] = 0.0
    tri_actionnaires_apres_carried: Optional[float] = 0.0

    @classmethod
    def from_orm(cls, obj):
        created_at = obj.created_at
        if isinstance(created_at, datetime):
            created_at = created_at.strftime("%Y-%m-%d")
        
        # Convertir Decimal en float si nécessaire
        def to_float(value):
            if value is None:
                return None
            return float(value) if hasattr(value, '__float__') else value
        
        return cls(
            id=obj.id,  # type: ignore
            nom=obj.nom,
            statut=getattr(obj, 'statut', None),  # type: ignore
            created_at=created_at,  # type: ignore
            quartier=getattr(obj, 'quartier', None),
            type_developpement=getattr(obj, 'type_developpement', None),
            superficie=to_float(getattr(obj, 'superficie', None)),
            unite_superficie=getattr(obj, 'unite_superficie', None),
            tri_net_projet=0.0,  # Toujours 0 pour l'instant
            tri_net_actionnaires=0.0,  # Toujours 0 pour l'instant
            tri_actionnaires_apres_carried=0.0,  # Toujours 0 pour l'instant
        )

    class Config:
        from_attributes = True
