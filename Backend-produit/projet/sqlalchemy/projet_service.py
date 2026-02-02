"""
Service ORM pour Projet - Async
"""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import HTTPException
import sys
import os

# Imports relatifs
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from projet.sqlalchemy.models import Projet
from projet.pydantic.projet import ProjetCreate, ProjetUpdate, ProjetOut


def generate_projet_name(quartier: str, type_developpement: str, superficie: float, unite_superficie: str) -> str:
    """Génère le nom automatique du projet"""
    # Formater la superficie : si c'est un entier, pas de décimales, sinon garder le point décimal
    if superficie % 1 == 0:
        superficie_str = str(int(superficie))
    else:
        # Convertir en string et garder le point décimal
        superficie_str = str(superficie)
    return f"{quartier}_{type_developpement}_{superficie_str}_{unite_superficie}"


async def create_projet(db: AsyncSession, projet_data: ProjetCreate) -> Projet:
    """Crée un nouveau projet avec génération automatique du nom si nécessaire"""
    data = projet_data.model_dump()
    
    # Sauvegarder la superficie et l'unité originales pour générer le nom
    superficie_originale = data.get('superficie')
    unite_originale = data.get('unite_superficie')
    
    # Si les champs sont fournis, générer le nom automatiquement AVANT conversion
    if data.get('quartier') and data.get('type_developpement') and superficie_originale and unite_originale:
        if not data.get('nom') or data['nom'] == '':
            data['nom'] = generate_projet_name(
                data['quartier'],
                data['type_developpement'],
                float(superficie_originale),
                unite_originale  # Utiliser l'unité originale pour le nom
            )
    
    # Convertir la superficie en m² pour le stockage si l'unité est "hec" (1 hectare = 10000 m²)
    if data.get('unite_superficie') == 'hec' and data.get('superficie'):
        data['superficie'] = float(data['superficie']) * 10000
        data['unite_superficie'] = 'm2'  # Toujours stocker en m² dans la base
    
    # Vérifier qu'un nom est défini
    if not data.get('nom') or data['nom'] == '':
        raise HTTPException(
            status_code=400,
            detail="Le nom du projet est requis. Fournissez soit 'nom', soit 'quartier', 'type_developpement', 'superficie' et 'unite_superficie' pour génération automatique."
        )
    
    # Définir le statut par défaut si non fourni
    if not data.get('statut'):
        data['statut'] = 'opportunite'
    
    projet = Projet(**data)
    db.add(projet)
    await db.commit()
    await db.refresh(projet)
    return projet


async def get_projet_by_id(db: AsyncSession, projet_id: int) -> Projet:
    """Récupère un projet par son ID"""
    result = await db.execute(select(Projet).filter(Projet.id == projet_id))
    projet = result.scalar_one_or_none()
    if not projet:
        raise HTTPException(status_code=404, detail="Projet non trouvé")
    return projet


async def update_projet(db: AsyncSession, projet_id: int, updates: ProjetUpdate) -> Projet:
    """Met à jour un projet et crée une entrée d'historique si le statut change"""
    from projet.sqlalchemy.historique_service import create_historique_entry
    
    projet = await get_projet_by_id(db, projet_id)
    update_data = updates.model_dump(exclude_unset=True)
    
    # Vérifier si le statut change
    ancien_statut = projet.statut or 'opportunite'
    nouveau_statut = update_data.get('statut')
    
    # Construire le motif avec les champs "retenu" si présents
    motif = update_data.get('motif', '')
    champs_retenu = []
    
    if update_data.get('vendeur'):
        champs_retenu.append(f"Vendeur: {update_data['vendeur']}")
    if update_data.get('intermediaire'):
        champs_retenu.append(f"Intermédiaire: {update_data['intermediaire']}")
    if update_data.get('negociateur'):
        champs_retenu.append(f"Négociateur: {update_data['negociateur']}")
    if update_data.get('statut_disponibilite'):
        champs_retenu.append(f"Statut disponibilité: {update_data['statut_disponibilite']}")
    
    # Ajouter les champs "retenu" au motif (structuré ligne par ligne)
    if champs_retenu:
        if motif:
            motif += "\n" + "\n".join(champs_retenu)
        else:
            motif = "\n".join(champs_retenu)
    
    # Sauvegarder la superficie et l'unité originales pour générer le nom (avant conversion)
    superficie_originale = update_data.get('superficie')
    unite_originale = update_data.get('unite_superficie')
    
    # Si superficie ou unite_superficie changent, régénérer le nom si quartier et type_developpement existent
    # Utiliser les valeurs ORIGINALES (avant conversion) pour le nom
    if ('superficie' in update_data or 'unite_superficie' in update_data) and projet.quartier and projet.type_developpement:
        if superficie_originale and unite_originale:
            projet.nom = generate_projet_name(
                projet.quartier,
                projet.type_developpement,
                float(superficie_originale),
                unite_originale  # Utiliser l'unité originale pour le nom
            )
    
    # Convertir la superficie en m² pour le stockage si l'unité est "hec" (1 hectare = 10000 m²)
    if unite_originale == 'hec' and superficie_originale:
        update_data['superficie'] = float(superficie_originale) * 10000
        update_data['unite_superficie'] = 'm2'  # Toujours stocker en m² dans la base
    
    # Mettre à jour uniquement les champs qui existent dans le modèle Projet
    champs_projet = ['nom', 'statut', 'quartier', 'type_developpement', 'superficie', 'unite_superficie']
    for field in champs_projet:
        if field in update_data:
            setattr(projet, field, update_data[field])
    
    await db.flush()
    
    # Si le statut a changé, créer une entrée d'historique
    if nouveau_statut and nouveau_statut != ancien_statut:
        document_path = update_data.get('document_path')
        # Si document_path est une liste, la convertir en JSON string
        if isinstance(document_path, list):
            import json
            document_path = json.dumps(document_path) if document_path else None
        await create_historique_entry(
            db=db,
            projet_id=projet_id,
            ancien_statut=ancien_statut,
            nouveau_statut=nouveau_statut,
            motif=motif,
            document_path=document_path
        )
    
    await db.commit()
    await db.refresh(projet)
    return projet


async def delete_projet(db: AsyncSession, projet_id: int) -> dict:
    """Supprime un projet"""
    import logging
    from sqlalchemy import delete, select
    from projet.sqlalchemy.models import Projet
    
    logger = logging.getLogger(__name__)
    
    try:
        # Vérifier que le projet existe
        check_stmt = select(Projet).where(Projet.id == projet_id)
        check_result = await db.execute(check_stmt)
        projet = check_result.scalar_one_or_none()
        
        if projet is None:
            raise HTTPException(status_code=404, detail="Projet non trouvé")
        
        # Supprimer le projet
        stmt = delete(Projet).where(Projet.id == projet_id)
        result = await db.execute(stmt)
        
        if result.rowcount == 0:
            await db.rollback()
            raise HTTPException(status_code=404, detail="Projet non trouvé")
        
        # Commit la transaction
        await db.commit()
        
        return {"message": "Projet supprimé avec succès"}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Erreur lors de la suppression du projet {projet_id}: {str(e)}", exc_info=True)
        await db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Erreur lors de la suppression du projet: {str(e)}"
        )


async def list_projets(db: AsyncSession) -> list[Projet]:
    """Liste tous les projets"""
    result = await db.execute(select(Projet))
    projets = result.scalars().all()
    return list(projets)
