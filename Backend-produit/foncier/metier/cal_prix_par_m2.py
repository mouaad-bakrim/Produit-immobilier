"""
Calcul prix par m² - Foncier
"""
from typing import Optional


def calculate_prix_par_m2(price_mad: float, surface_m2: float) -> Optional[float]:
    """
    Calcule le prix par m²
    Retourne None si surface_m2 <= 0
    """
    if surface_m2 <= 0:
        return None
    return price_mad / surface_m2
