"""
Validation surface_m2 - Foncier
"""
from fastapi import HTTPException


def validate_surface_m2(surface_m2: float) -> None:
    """
    Valide que surface_m2 est strictement positif
    Lève HTTPException si invalide
    """
    if surface_m2 <= 0:
        raise HTTPException(
            status_code=400,
            detail="La surface doit être strictement positive (surface_m2 > 0)"
        )
