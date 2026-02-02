"""
MinIO API Routes - Endpoints pour gestion fichiers MinIO (Foncier)
"""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, Form
from sqlalchemy.ext.asyncio import AsyncSession
import sys
import os
import asyncio
import json

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from config.config_postgres import get_db
from projet.sqlalchemy.projet_service import get_projet_by_id
from foncier.sqlalchemy.foncier_service import get_foncier_by_id
from foncier.sqlalchemy.parcelle_service import get_parcelle_by_id
from foncier.minio.minio_orm import upload_document, get_document_url, delete_document, list_documents_in_folder

router = APIRouter(tags=["MinIO Foncier"])


@router.post("/{projet_id}/fonciers/{foncier_id}/upload-document")
async def upload_foncier_document(
    projet_id: int,
    foncier_id: int,
    file: UploadFile = File(...),
    document_type: str = Form("cadastral_plan"),  # "cadastral_plan" ou "urbanisme_note"
    replace: bool = Form(False),
    db: AsyncSession = Depends(get_db),
):
    """Upload un document PDF pour le foncier (cadastral_plan ou urbanisme_note)"""
    # Vérifier que le projet existe et récupérer son nom
    projet = await get_projet_by_id(db, projet_id)
    
    # Vérifier que le foncier existe et appartient au projet
    foncier = await get_foncier_by_id(db, foncier_id)
    if foncier.projet_id != projet_id:
        raise HTTPException(
            status_code=400, detail="Foncier n'appartient pas à ce projet"
        )
    
    # Vérifier que c'est un PDF
    if not file.filename or not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Le fichier doit être un PDF")
    
    # Mapper document_type vers field_name
    if document_type == "urbanisme_note":
        field_name = "urbanisme_note_path"
    else:  # cadastral_plan par défaut
        field_name = "cadastral_plan_path"
        document_type = "cadastral_plan"
    
    # Lire le contenu du fichier
    content = await file.read()
    
    # Upload vers MinIO (exécuter dans un thread séparé)
    result = await asyncio.to_thread(
        upload_document,
        projet.nom,
        foncier_id,
        document_type,
        content,
        file.filename or "document.pdf"
    )
    
    # Récupérer la liste existante depuis la DB
    existing_files = []
    current_value = getattr(foncier, field_name)
    if current_value:
        if isinstance(current_value, str):
            try:
                existing_files = json.loads(current_value)
                if not isinstance(existing_files, list):
                    existing_files = [existing_files] if existing_files else []
            except (json.JSONDecodeError, TypeError):
                existing_files = [current_value]
        elif isinstance(current_value, list):
            existing_files = current_value
    
    # Ajouter ou remplacer
    if replace:
        existing_files = [result["document_path"]]
    else:
        existing_files.append(result["document_path"])
    
    # Mettre à jour dans la DB
    setattr(foncier, field_name, json.dumps(existing_files) if existing_files else None)
    await db.commit()
    await db.refresh(foncier)
    
    return {
        "message": "Document uploadé avec succès",
        "document_path": result["document_path"],
        "original_filename": result["original_filename"],
        field_name: existing_files
    }


@router.post("/{projet_id}/fonciers/{foncier_id}/parcelles/{parcelle_id}/upload-certificate")
async def upload_parcelle_certificate(
    projet_id: int,
    foncier_id: int,
    parcelle_id: int,
    file: UploadFile = File(...),
    replace: bool = Form(False),
    db: AsyncSession = Depends(get_db),
):
    """Upload un certificat de propriété PDF pour une parcelle"""
    # Vérifier que le projet existe et récupérer son nom
    projet = await get_projet_by_id(db, projet_id)
    
    # Vérifier que le foncier existe et appartient au projet
    foncier = await get_foncier_by_id(db, foncier_id)
    if foncier.projet_id != projet_id:
        raise HTTPException(
            status_code=400, detail="Foncier n'appartient pas à ce projet"
        )
    
    # Vérifier que la parcelle existe et appartient au foncier
    parcelle = await get_parcelle_by_id(db, parcelle_id)
    if parcelle.foncier_id != foncier_id:
        raise HTTPException(
            status_code=400, detail="Parcelle n'appartient pas à ce foncier"
        )
    
    # Vérifier que c'est un PDF
    if not file.filename or not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Le fichier doit être un PDF")
    
    # Lire le contenu du fichier
    content = await file.read()
    
    # Upload vers MinIO (exécuter dans un thread séparé)
    # Utiliser parcel_number au lieu de parcelle_id
    result = await asyncio.to_thread(
        upload_document,
        projet.nom,
        foncier_id,
        "property_certificate",
        content,
        file.filename or "certificate.pdf",
        parcelle.parcel_number  # Utiliser parcel_number pour créer le dossier parcel_1, parcel_2, etc.
    )
    
    # Récupérer la liste existante depuis la DB
    existing_files = []
    if parcelle.property_certificate_path:
        if isinstance(parcelle.property_certificate_path, str):
            try:
                existing_files = json.loads(parcelle.property_certificate_path)
                if not isinstance(existing_files, list):
                    existing_files = [existing_files] if existing_files else []
            except (json.JSONDecodeError, TypeError):
                existing_files = [parcelle.property_certificate_path]
        elif isinstance(parcelle.property_certificate_path, list):
            existing_files = parcelle.property_certificate_path
    
    # Ajouter ou remplacer
    if replace:
        existing_files = [result["document_path"]]
    else:
        existing_files.append(result["document_path"])
    
    # Mettre à jour dans la DB
    parcelle.property_certificate_path = json.dumps(existing_files) if existing_files else None
    await db.commit()
    await db.refresh(parcelle)
    
    return {
        "message": "Certificat uploadé avec succès",
        "document_path": result["document_path"],
        "original_filename": result["original_filename"],
        "property_certificate_path": existing_files
    }


@router.get("/documents/preview")
async def preview_document(document_path: str = Query(..., description="Chemin du document dans MinIO")):
    """Génère une URL signée pour prévisualiser un document depuis MinIO"""
    if not document_path:
        raise HTTPException(status_code=400, detail="document_path est requis")
    
    # Générer l'URL signée MinIO (valide 1 heure) - exécuter dans un thread séparé
    url = await asyncio.to_thread(get_document_url, document_path, 3600)
    
    if not url:
        raise HTTPException(status_code=404, detail="Document non trouvé ou erreur lors de la génération de l'URL")
    
    # Retourner l'URL pour que le frontend puisse l'utiliser dans un iframe
    return {"url": url}


@router.delete("/documents/delete")
async def delete_document_endpoint(document_path: str = Query(..., description="Chemin du document dans MinIO")):
    """Supprime un document de MinIO"""
    if not document_path:
        raise HTTPException(status_code=400, detail="document_path est requis")
    
    # Supprimer le document de MinIO - exécuter dans un thread séparé
    success = await asyncio.to_thread(delete_document, document_path)
    
    if not success:
        raise HTTPException(status_code=404, detail="Document non trouvé ou erreur lors de la suppression")
    
    return {"message": "Document supprimé avec succès"}
