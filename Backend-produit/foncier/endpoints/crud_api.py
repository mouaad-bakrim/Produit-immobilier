"""
Routes FastAPI pour Foncier - Async
"""
from fastapi import APIRouter, Depends, HTTPException, Form
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, cast
import sys
import os
import json
from datetime import date

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from config.config_postgres import get_db
from foncier.pydantic.foncier import FoncierCreate, FoncierOut, ParcelleCreate, AcquisitionCreate
from foncier.sqlalchemy.foncier_service import (
    create_foncier,
    get_foncier_by_id,
    update_foncier,
    delete_foncier,
    get_fonciers_by_projet,
)
from foncier.minio.minio_orm import list_documents_in_folder
from projet.sqlalchemy.projet_service import get_projet_by_id

router = APIRouter(tags=["Foncier"])


@router.post("/{projet_id}/fonciers", response_model=dict)
async def create_foncier_entry(
    projet_id: int,
    google_maps_link: str = Form(...),
    surface_m2: float = Form(...),
    acquisition: str = Form(...),
    parcels: str = Form(...),
    notes: str = Form(None),
    db: AsyncSession = Depends(get_db),
):
    """Créer un nouveau foncier"""
    acquisition_dict = json.loads(acquisition)
    parcels_list = json.loads(parcels)

    acquisition_obj = AcquisitionCreate.model_validate(acquisition_dict)
    parcels_objs = [ParcelleCreate.model_validate(p) for p in parcels_list]

    foncier_data = FoncierCreate(
        google_maps_link=google_maps_link,
        surface_m2=surface_m2,
        cadastral_plan_path=None,
        urbanisme_note_path=None,
        notes=notes if notes else None,
        acquisition=acquisition_obj,
        parcels=parcels_objs,
        projet_id=projet_id,
    )
    foncier = await create_foncier(db, foncier_data)

    return {"message": "Foncier créé avec succès", "id": foncier.id}


@router.get("/{projet_id}/fonciers/export-excel")
async def export_foncier_excel(
    projet_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Exporte les informations du foncier en fichier Excel."""
    from fastapi.responses import StreamingResponse
    import io
    import xlsxwriter
    
    # Récupérer le projet
    projet = await get_projet_by_id(db, projet_id)
    
    # Récupérer le foncier
    fonciers = await get_fonciers_by_projet(db, projet_id)
    if not fonciers:
        raise HTTPException(status_code=404, detail="Aucun foncier trouvé pour ce projet")
    
    foncier = fonciers[0]  # Prendre le premier foncier
    
    # Calculer les valeurs
    nom_projet = projet.nom
    localisation = foncier.google_maps_link or ""
    superficie_totale = float(foncier.surface_m2) if foncier.surface_m2 else 0
    
    prix_acquisition = 0
    prix_par_m2 = 0
    date_achat = ""
    duree_achat = 0
    
    if foncier.acquisition:
        prix_acquisition = float(foncier.acquisition.price_mad) if foncier.acquisition.price_mad else 0
        if superficie_totale > 0:
            prix_par_m2 = prix_acquisition / superficie_totale
        
        if foncier.acquisition.compromis_date:
            date_achat = foncier.acquisition.compromis_date.strftime("%m/%d/%Y")
        
        # Calculer la durée max des échéanciers
        if foncier.acquisition.echeanciers:
            duree_achat = max([e.duration_months or 0 for e in foncier.acquisition.echeanciers])
    
    # Créer le fichier Excel en mémoire
    output = io.BytesIO()
    workbook = xlsxwriter.Workbook(output, {'in_memory': True})
    worksheet = workbook.add_worksheet("Informations Projet")
    
    # Formats
    header_format = workbook.add_format({
        'bold': True,
        'bg_color': '#366092',
        'font_color': 'white',
        'align': 'center',
        'valign': 'vcenter',
        'font_size': 14,
        'border': 1
    })
    
    label_format = workbook.add_format({
        'bg_color': '#D9E1F2',
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    value_format = workbook.add_format({
        'bg_color': '#FFFFFF',
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    value_format_grey = workbook.add_format({
        'bg_color': '#F2F2F2',
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    number_format = workbook.add_format({
        'bg_color': '#FFFFFF',
        'num_format': '#,##0',
        'align': 'right',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    number_format_grey = workbook.add_format({
        'bg_color': '#F2F2F2',
        'num_format': '#,##0',
        'align': 'right',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    decimal_format = workbook.add_format({
        'bg_color': '#FFFFFF',
        'num_format': '#,##0.00',
        'align': 'right',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    decimal_format_grey = workbook.add_format({
        'bg_color': '#F2F2F2',
        'num_format': '#,##0.00',
        'align': 'right',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    # Largeurs de colonnes
    worksheet.set_column(0, 0, 30)  # Colonne des labels
    worksheet.set_column(1, 1, 50)   # Colonne des valeurs
    
    # Écrire le header
    worksheet.write(0, 0, "Informations Projet", header_format)
    worksheet.merge_range(0, 0, 0, 1, "Informations Projet", header_format)
    
    # Données du tableau (label, value, type)
    data = [
        ("Nom du projet", nom_projet, "text"),
        ("Localisation", localisation, "text"),
        ("Superficie totale", superficie_totale, "integer"),
        ("Prix par m²", prix_par_m2, "decimal"),
        ("Prix d'acquisition", prix_acquisition, "integer"),
        ("Date Achat du terrain", date_achat, "text"),
        ("Durée d'achat", duree_achat, "integer"),
    ]
    
    # Écrire les données avec lignes alternées
    row = 1
    for i, (label, value, value_type) in enumerate(data):
        is_grey = i % 2 == 0  # Lignes paires en gris
        
        # Label
        label_fmt = label_format if is_grey else value_format
        worksheet.write(row, 0, label, label_fmt)
        
        # Valeur selon le type
        if value_type == "integer" and isinstance(value, (int, float)):
            value_fmt = number_format_grey if is_grey else number_format
            worksheet.write(row, 1, value, value_fmt)
        elif value_type == "decimal" and isinstance(value, (int, float)):
            value_fmt = decimal_format_grey if is_grey else decimal_format
            worksheet.write(row, 1, value, value_fmt)
        else:
            value_fmt = value_format_grey if is_grey else value_format
            worksheet.write(row, 1, value, value_fmt)
        
        row += 1
    
    workbook.close()
    output.seek(0)
    
    # Retourner le fichier
    filename = f"Informations_Projet_{nom_projet.replace(' ', '_')}.xlsx"
    return StreamingResponse(
        io.BytesIO(output.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/{projet_id}/fonciers/{foncier_id}", response_model=FoncierOut)
async def read_foncier_entry(
    projet_id: int,
    foncier_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Récupère un foncier par son ID"""
    foncier = await get_foncier_by_id(db, foncier_id)

    if foncier.projet_id is None:
        raise HTTPException(status_code=500, detail="projet_id non disponible")
    if cast(int, foncier.projet_id) != projet_id:
        raise HTTPException(
            status_code=400, detail="Foncier n'appartient pas à ce projet"
        )
    return FoncierOut.model_validate(foncier)


@router.put("/{projet_id}/fonciers/{foncier_id}", response_model=FoncierOut)
async def update_foncier_entry(
    projet_id: int,
    foncier_id: int,
    surface_m2: float = Form(...),
    google_maps_link: str = Form(...),
    acquisition: str = Form(...),
    parcels: str = Form(...),
    notes: str = Form(None),
    db: AsyncSession = Depends(get_db),
):
    """Met à jour un foncier"""
    foncier = await get_foncier_by_id(db, foncier_id)

    if foncier.projet_id != projet_id:
        raise HTTPException(
            status_code=400, detail="Foncier n'appartient pas à ce projet"
        )

    acquisition_dict = json.loads(acquisition)
    parcels_list = json.loads(parcels)

    # Valider les parcelles avec Pydantic
    parcels_objs = [ParcelleCreate.model_validate(p) for p in parcels_list]

    # Parser les dates
    if acquisition_dict.get("compromis_date"):
        try:
            acquisition_dict["compromis_date"] = date.fromisoformat(
                acquisition_dict["compromis_date"]
            )
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid compromis_date format")

    if "echeanciers" in acquisition_dict:
        for e in acquisition_dict["echeanciers"]:
            raw_date = e.get("calculated_date")
            if raw_date:
                try:
                    e["calculated_date"] = date.fromisoformat(raw_date)
                except ValueError:
                    e["calculated_date"] = None

    # Récupérer les listes de fichiers existantes depuis la DB
    foncier_refreshed = await get_foncier_by_id(db, foncier_id)
    
    # Convertir JSON string en list si nécessaire
    urbanisme_note_path = foncier_refreshed.urbanisme_note_path
    if isinstance(urbanisme_note_path, str):
        try:
            urbanisme_note_path = json.loads(urbanisme_note_path)
        except (json.JSONDecodeError, TypeError):
            urbanisme_note_path = [urbanisme_note_path] if urbanisme_note_path else None
    
    cadastral_plan_path = foncier_refreshed.cadastral_plan_path
    if isinstance(cadastral_plan_path, str):
        try:
            cadastral_plan_path = json.loads(cadastral_plan_path)
        except (json.JSONDecodeError, TypeError):
            cadastral_plan_path = [cadastral_plan_path] if cadastral_plan_path else None
    
    updated_foncier = await update_foncier(
        db=db,
        foncier_id=foncier_id,
        surface_m2=surface_m2,
        google_maps_link=google_maps_link,
        acquisition=acquisition_dict,
        parcels=[p.model_dump() for p in parcels_objs],
        urbanisme_note_path=urbanisme_note_path,
        cadastral_plan_path=cadastral_plan_path,
        notes=notes if notes else None,
    )
    return FoncierOut.model_validate(updated_foncier)


@router.delete("/{projet_id}/fonciers/{foncier_id}", response_model=dict)
async def delete_foncier_entry(
    projet_id: int,
    foncier_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Supprime un foncier"""
    foncier = await get_foncier_by_id(db, foncier_id)
    projet_id_from_db = foncier.projet_id
    if projet_id_from_db is None:
        raise HTTPException(status_code=500, detail="projet_id non disponible")

    if cast(int, projet_id_from_db) != projet_id:
        raise HTTPException(
            status_code=400, detail="Foncier n'appartient pas à ce projet"
        )
    return await delete_foncier(db, foncier_id)


@router.get("/{projet_id}/fonciers", response_model=List[FoncierOut])
async def list_fonciers_by_projet(
    projet_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Liste tous les fonciers d'un projet et synchronise les fichiers depuis MinIO"""
    import asyncio
    
    fonciers = await get_fonciers_by_projet(db, projet_id)
    
    # Synchroniser les fichiers depuis MinIO pour chaque foncier
    try:
        projet = await get_projet_by_id(db, projet_id)
        
        for foncier in fonciers:
            updated = False
            
            # Synchroniser les fichiers plan cadastral
            cadastral_files = await asyncio.to_thread(
                list_documents_in_folder,
                projet.nom,
                "cadastral_plan"
            )
            if cadastral_files:
                cadastral_paths = [f["document_path"] for f in cadastral_files]
                foncier.cadastral_plan_path = json.dumps(cadastral_paths) if cadastral_paths else None
                updated = True
            
            # Synchroniser les fichiers note d'urbanisme
            urbanisme_files = await asyncio.to_thread(
                list_documents_in_folder,
                projet.nom,
                "urbanisme_note"
            )
            if urbanisme_files:
                urbanisme_paths = [f["document_path"] for f in urbanisme_files]
                foncier.urbanisme_note_path = json.dumps(urbanisme_paths) if urbanisme_paths else None
                updated = True
            
            # Synchroniser les certificats de parcelle - un dossier par parcelle
            if foncier.parcels:
                for parcelle in foncier.parcels:
                    parcelle_files = await asyncio.to_thread(
                        list_documents_in_folder,
                        projet.nom,
                        "property_certificate",
                        parcelle.parcel_number  # Lister les fichiers du dossier parcel_{parcel_number}
                    )
                    if parcelle_files:
                        cert_paths = [f["document_path"] for f in parcelle_files]
                        parcelle.property_certificate_path = json.dumps(cert_paths) if cert_paths else None
                        updated = True
            
            if updated:
                await db.commit()
                await db.refresh(foncier)
        
        # Recharger les fonciers avec les relations après mise à jour
        fonciers = await get_fonciers_by_projet(db, projet_id)
    except Exception as e:
        print(f"Erreur lors de la synchronisation MinIO: {e}")
        import traceback
        traceback.print_exc()
        # Continuer même en cas d'erreur
    
    return [FoncierOut.model_validate(f) for f in fonciers]
