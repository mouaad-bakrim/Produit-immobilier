"""
Pydantic - Schémas pour module Foncier
"""
from foncier.pydantic.foncier import FoncierCreate, FoncierOut, FoncierUpdate
from foncier.pydantic.acquisition import AcquisitionCreate, AcquisitionOut
from foncier.pydantic.parcelle import ParcelleCreate, ParcelleOut
from foncier.pydantic.echeancier import EcheancierCreate, EcheancierOut

__all__ = [
    "FoncierCreate",
    "FoncierOut",
    "FoncierUpdate",
    "AcquisitionCreate",
    "AcquisitionOut",
    "ParcelleCreate",
    "ParcelleOut",
    "EcheancierCreate",
    "EcheancierOut",
]
