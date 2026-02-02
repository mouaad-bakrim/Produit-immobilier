"""
Export Excel pour Foncier
"""
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
import sys
import os
import io
import xlsxwriter

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from config.config_postgres import get_db
from projet.sqlalchemy.projet_service import get_projet_by_id
from foncier.sqlalchemy.foncier_service import get_fonciers_by_projet

router = APIRouter(tags=["Foncier Export"])


@router.get("/{projet_id}/fonciers/export-excel")
async def export_foncier_excel(
    projet_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Exporte les informations du foncier en fichier Excel."""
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
    
    # Définir les formats
    header_format = workbook.add_format({
        'bold': True,
        'font_color': 'white',
        'bg_color': '#0D9488',  # Teal foncé
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 12
    })
    
    label_format = workbook.add_format({
        'bg_color': '#F3F4F6',  # Gris clair
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    value_format = workbook.add_format({
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    value_format_grey = workbook.add_format({
        'bg_color': '#F3F4F6',  # Gris clair pour lignes alternées
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    number_format = workbook.add_format({
        'num_format': '#,##0',
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    number_format_grey = workbook.add_format({
        'num_format': '#,##0',
        'bg_color': '#F3F4F6',
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    # Format pour prix par m² (peut avoir des décimales)
    decimal_format = workbook.add_format({
        'num_format': '#,##0.00',
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    decimal_format_grey = workbook.add_format({
        'num_format': '#,##0.00',
        'bg_color': '#F3F4F6',
        'align': 'left',
        'valign': 'vcenter',
        'border': 1,
        'font_size': 11
    })
    
    # Définir les largeurs de colonnes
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
