"""
Schémas Pydantic pour Parcelle
"""
from typing import List, Optional, Union
from pydantic import BaseModel, Field


class ParcelleBase(BaseModel):
    parcel_number: int = Field(..., description="Numéro de la parcelle.")
    parcel_reference: Optional[str] = Field(None, description="Référence parcelle (ex: 9hdh_d12).")
    legal_type: Optional[str] = Field(None, description="Type légal du terrain.")
    property_certificate_path: Optional[Union[str, List[str]]] = Field(
        None, description="Chemin du certificat de propriété (string ou liste de fichiers)."
    )


class ParcelleCreate(ParcelleBase):
    """Pour la création d'une parcelle."""
    pass


class ParcelleOut(ParcelleBase):
    id: int

    class Config:
        from_attributes = True
