"""
Schémas Pydantic pour Acquisition
"""
from typing import List, Optional
from pydantic import BaseModel, Field
from datetime import date
from foncier.pydantic.echeancier import EcheancierCreate, EcheancierOut


class AcquisitionBase(BaseModel):
    price_mad: float = Field(..., description="Prix total en MAD.")
    compromis_date: Optional[date] = Field(None, description="Date du compromis de vente.")

    class Config:
        json_encoders = {date: lambda v: v.isoformat() if v else None}


class AcquisitionCreate(AcquisitionBase):
    echeanciers: List[EcheancierCreate] = Field(default_factory=list)


class AcquisitionOut(AcquisitionBase):
    id: int
    echeanciers: List[EcheancierOut] = Field(default_factory=list)

    class Config:
        from_attributes = True
        json_encoders = {date: lambda v: v.isoformat() if v else None}
