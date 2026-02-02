"""
SQLAlchemy - Modèles et Services pour module Foncier
"""
from foncier.sqlalchemy.models import Foncier, Acquisition, Echeancier, Parcelle
from foncier.sqlalchemy.foncier_service import (
    create_foncier,
    get_foncier_by_id,
    update_foncier,
    delete_foncier,
    get_fonciers_by_projet,
)
from foncier.sqlalchemy.acquisition_service import (
    get_acquisition_by_id,
    get_acquisition_by_foncier_id,
)
from foncier.sqlalchemy.parcelle_service import (
    get_parcelle_by_id,
    get_parcelles_by_foncier_id,
)

__all__ = [
    "Foncier",
    "Acquisition",
    "Echeancier",
    "Parcelle",
    "create_foncier",
    "get_foncier_by_id",
    "update_foncier",
    "delete_foncier",
    "get_fonciers_by_projet",
    "get_acquisition_by_id",
    "get_acquisition_by_foncier_id",
    "get_parcelle_by_id",
    "get_parcelles_by_foncier_id",
]
