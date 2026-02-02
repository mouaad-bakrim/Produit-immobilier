"""
Schémas Pydantic pour Foncier
"""
from typing import List, Optional, Union
from pydantic import BaseModel, Field
from datetime import date
from foncier.pydantic.acquisition import AcquisitionCreate, AcquisitionOut
from foncier.pydantic.parcelle import ParcelleCreate, ParcelleOut


class FoncierBase(BaseModel):
    google_maps_link: Optional[str] = Field(None, description="Lien vers la localisation du terrain.")
    surface_m2: float = Field(..., description="Surface du terrain en m².")
    cadastral_plan_path: Optional[Union[str, List[str]]] = Field(
        None, description="Chemin du plan cadastral (string ou liste de fichiers)."
    )
    urbanisme_note_path: Optional[Union[str, List[str]]] = Field(
        None, description="Chemin de la note d'urbanisme (string ou liste de fichiers)."
    )
    notes: Optional[str] = Field(None, description="Notes/commentaires sur le foncier.")

    class Config:
        json_encoders = {date: lambda v: v.isoformat() if v else None}


class FoncierCreate(FoncierBase):
    projet_id: int = Field(..., description="ID du projet associé.")
    acquisition: Optional[AcquisitionCreate] = None
    parcels: List[ParcelleCreate] = Field(default_factory=list)


class FoncierOut(FoncierBase):
    id: int
    projet_id: int
    acquisition: Optional[AcquisitionOut] = None
    parcels: List[ParcelleOut] = Field(default_factory=list)

    class Config:
        from_attributes = True
        json_encoders = {date: lambda v: v.isoformat() if v else None}


class FoncierUpdate(BaseModel):
    """Pour la mise à jour du foncier."""
    google_maps_link: Optional[str] = None
    surface_m2: Optional[float] = None
    cadastral_plan_path: Optional[Union[str, List[str]]] = None
    urbanisme_note_path: Optional[Union[str, List[str]]] = None
    notes: Optional[str] = None
    parcels: Optional[List[ParcelleCreate]] = None

    class Config:
        from_attributes = True
        json_encoders = {date: lambda v: v.isoformat() if v else None}
