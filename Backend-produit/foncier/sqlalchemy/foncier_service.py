"""
Service ORM pour Foncier - Async
"""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from sqlalchemy.orm import selectinload
from fastapi import HTTPException
from typing import List, Optional, Union
import sys
import os
import json

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from foncier.sqlalchemy.models import Foncier, Acquisition, Echeancier, Parcelle
from foncier.pydantic.foncier import FoncierCreate, FoncierUpdate
from projet.sqlalchemy.models import Projet
from projet.sqlalchemy.projet_service import get_projet_by_id


async def create_foncier(db: AsyncSession, foncier_data: FoncierCreate) -> Foncier:
    """Crée un nouveau foncier avec acquisition et parcelles"""
    # Vérifier que le projet existe
    projet = await get_projet_by_id(db, foncier_data.projet_id)

    # Vérifier qu'il n'existe pas déjà un foncier pour ce projet
    result = await db.execute(
        select(Foncier).filter(Foncier.projet_id == foncier_data.projet_id)
    )
    existing_foncier = result.scalar_one_or_none()
    if existing_foncier:
        raise HTTPException(
            status_code=400,
            detail="Un foncier existe déjà pour ce projet. Veuillez le modifier plutôt que d'en créer un nouveau.",
        )

    # Convertir les listes en JSON si nécessaire
    cadastral_plan_path = foncier_data.cadastral_plan_path
    if isinstance(cadastral_plan_path, list):
        cadastral_plan_path = json.dumps(cadastral_plan_path) if cadastral_plan_path else None

    urbanisme_note_path = foncier_data.urbanisme_note_path
    if isinstance(urbanisme_note_path, list):
        urbanisme_note_path = json.dumps(urbanisme_note_path) if urbanisme_note_path else None

    # Créer le foncier
    foncier = Foncier(
        google_maps_link=foncier_data.google_maps_link,
        surface_m2=foncier_data.surface_m2,
        cadastral_plan_path=cadastral_plan_path,
        urbanisme_note_path=urbanisme_note_path,
        notes=foncier_data.notes,
        projet_id=foncier_data.projet_id,
    )

    # Créer l'acquisition si fournie
    if foncier_data.acquisition:
        acquisition_data = foncier_data.acquisition
        acquisition = Acquisition(
            price_mad=acquisition_data.price_mad,
            compromis_date=acquisition_data.compromis_date,
        )
        for echeancier_data in acquisition_data.echeanciers:
            echeancier = Echeancier(
                duration_months=echeancier_data.duration_months,
                calculated_date=echeancier_data.calculated_date,
                percentage=echeancier_data.percentage,
                amount_mad=echeancier_data.amount_mad,
            )
            acquisition.echeanciers.append(echeancier)

        foncier.acquisition = acquisition

    # Créer les parcelles
    for parcelle_data in foncier_data.parcels:
        property_certificate_path = parcelle_data.property_certificate_path
        if isinstance(property_certificate_path, list):
            property_certificate_path = json.dumps(property_certificate_path) if property_certificate_path else None

        parcelle = Parcelle(
            parcel_number=parcelle_data.parcel_number,
            parcel_reference=parcelle_data.parcel_reference,
            legal_type=parcelle_data.legal_type,
            property_certificate_path=property_certificate_path,
        )
        foncier.parcels.append(parcelle)

    db.add(foncier)
    await db.commit()
    await db.refresh(foncier)
    # Recharger avec les relations
    result = await db.execute(
        select(Foncier)
        .options(
            selectinload(Foncier.acquisition).selectinload(Acquisition.echeanciers),
            selectinload(Foncier.parcels)
        )
        .filter(Foncier.id == foncier.id)
    )
    foncier = result.scalar_one()
    return foncier


async def get_foncier_by_id(db: AsyncSession, foncier_id: int) -> Foncier:
    """Récupère un foncier par son ID avec ses relations"""
    result = await db.execute(
        select(Foncier)
        .options(
            selectinload(Foncier.acquisition).selectinload(Acquisition.echeanciers),
            selectinload(Foncier.parcels)
        )
        .filter(Foncier.id == foncier_id)
    )
    foncier = result.scalar_one_or_none()
    if not foncier:
        raise HTTPException(status_code=404, detail="Foncier non trouvé.")
    return foncier


async def get_fonciers_by_projet(db: AsyncSession, projet_id: int) -> List[Foncier]:
    """Récupère tous les fonciers d'un projet avec leurs relations"""
    result = await db.execute(
        select(Foncier)
        .options(
            selectinload(Foncier.acquisition).selectinload(Acquisition.echeanciers),
            selectinload(Foncier.parcels)
        )
        .filter(Foncier.projet_id == projet_id)
    )
    fonciers = result.scalars().all()
    return list(fonciers)


async def update_foncier(
    db: AsyncSession,
    foncier_id: int,
    surface_m2: float,
    google_maps_link: str,
    acquisition: dict,
    parcels: list,
    urbanisme_note_path: Optional[Union[str, List[str]]],
    cadastral_plan_path: Optional[Union[str, List[str]]],
    notes: Optional[str] = None,
) -> Foncier:
    """Met à jour un foncier"""
    foncier = await get_foncier_by_id(db, foncier_id)

    foncier.surface_m2 = surface_m2
    foncier.google_maps_link = google_maps_link

    # Mettre à jour les notes si fournies
    if notes is not None:
        foncier.notes = notes

    # Préserver les listes de fichiers existantes si elles sont passées
    if urbanisme_note_path is not None:
        if isinstance(urbanisme_note_path, str):
            urbanisme_note_path = [urbanisme_note_path]
        foncier.urbanisme_note_path = json.dumps(urbanisme_note_path) if urbanisme_note_path else None

    if cadastral_plan_path is not None:
        if isinstance(cadastral_plan_path, str):
            cadastral_plan_path = [cadastral_plan_path]
        foncier.cadastral_plan_path = json.dumps(cadastral_plan_path) if cadastral_plan_path else None

    # Mettre à jour l'acquisition
    if foncier.acquisition is None:
        foncier.acquisition = Acquisition()
    foncier.acquisition.price_mad = acquisition["price_mad"]
    foncier.acquisition.compromis_date = acquisition.get("compromis_date")

    # Supprimer les anciens échéanciers
    if foncier.acquisition and foncier.acquisition.echeanciers:
        echeancier_ids = [ech.id for ech in foncier.acquisition.echeanciers]
        if echeancier_ids:
            await db.execute(delete(Echeancier).where(Echeancier.id.in_(echeancier_ids)))
    await db.flush()

    # Créer les nouveaux échéanciers
    new_echeanciers = []
    for e in acquisition.get("echeanciers", []):
        # Mapper amount vers amount_mad si nécessaire
        echeancier_data = {
            "duration_months": e.get("duration_months", 0),
            "calculated_date": e.get("calculated_date"),
            "percentage": e.get("percentage"),
            "amount_mad": e.get("amount_mad") or e.get("amount"),  # Support both field names
        }
        new_echeanciers.append(Echeancier(**echeancier_data))
    foncier.acquisition.echeanciers = new_echeanciers

    # Préserver les certificats existants lors de la mise à jour
    existing_certificates = {}
    if foncier.parcels:
        for old_parcelle in foncier.parcels:
            if old_parcelle.property_certificate_path:
                existing_certificates[old_parcelle.parcel_number] = old_parcelle.property_certificate_path

    # Supprimer les anciennes parcelles
    if foncier.parcels:
        parcelle_ids = [p.id for p in foncier.parcels]
        if parcelle_ids:
            await db.execute(delete(Parcelle).where(Parcelle.id.in_(parcelle_ids)))
    await db.flush()

    # Créer les nouvelles parcelles
    for p in parcels:
        property_cert_path = p.get("property_certificate_path")
        if isinstance(property_cert_path, list):
            property_cert_path = json.dumps(property_cert_path) if property_cert_path else None

        new_parcelle = Parcelle(
            parcel_number=p.get("parcel_number"),
            parcel_reference=p.get("parcel_reference"),
            legal_type=p.get("legal_type"),
            property_certificate_path=existing_certificates.get(p.get("parcel_number"), property_cert_path),
        )
        foncier.parcels.append(new_parcelle)

    await db.commit()
    await db.refresh(foncier)
    return foncier


async def delete_foncier(db: AsyncSession, foncier_id: int) -> dict:
    """Supprime un foncier"""
    foncier = await get_foncier_by_id(db, foncier_id)
    db.delete(foncier)
    await db.commit()
    return {"message": "Foncier supprimé avec succès"}
