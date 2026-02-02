"""
MinIO Routes - Endpoints pour gestion fichiers MinIO
"""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.ext.asyncio import AsyncSession
import sys
import os
import asyncio

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from config.config_postgres import get_db
from projet.sqlalchemy.projet_service import get_projet_by_id
from projet.minio.minio_orm import upload_document, get_document_url, delete_document

router = APIRouter(tags=["MinIO"])


@router.post("/{projet_id}/historique/upload-document")
async def upload_historique_document(
    projet_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """Upload un document PDF pour l'historique d'un projet"""
    # Vérifier que le projet existe et récupérer son nom
    projet = await get_projet_by_id(db, projet_id)
    
    # Vérifier que c'est un PDF
    if not file.filename or not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Le fichier doit être un PDF")
    
    # Lire le contenu du fichier
    content = await file.read()
    
    # Upload vers MinIO avec le nom du projet (exécuter dans un thread séparé pour ne pas bloquer)
    result = await asyncio.to_thread(upload_document, projet.nom, content, file.filename or "document.pdf")
    
    return {
        "message": "Document uploadé avec succès",
        "document_path": result["document_path"],
        "original_filename": result["original_filename"],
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
