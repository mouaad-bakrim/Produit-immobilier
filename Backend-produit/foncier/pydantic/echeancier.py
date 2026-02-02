"""
Schémas Pydantic pour Echeancier
"""
from typing import Optional
from pydantic import BaseModel, Field
from datetime import date


class EcheancierBase(BaseModel):
    duration_months: int = Field(..., description="Nombre de mois de l'échéancier.")
    calculated_date: Optional[date] = Field(None, description="Date calculée de l'échéance.")
    percentage: Optional[float] = Field(None, description="Pourcentage du paiement.")
    amount_mad: Optional[float] = Field(None, description="Montant de l'échéance en MAD.")

    class Config:
        json_encoders = {date: lambda v: v.isoformat() if v else None}


class EcheancierCreate(EcheancierBase):
    """Pour la création d'un échéancier."""
    pass


class EcheancierOut(EcheancierBase):
    id: int

    class Config:
        from_attributes = True
        json_encoders = {date: lambda v: v.isoformat() if v else None}
