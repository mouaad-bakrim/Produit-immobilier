"""
Database Configuration - PostgreSQL async
"""
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy import text
from sqlalchemy.pool import NullPool
from typing import AsyncGenerator

# Importer config_env
from .config_env import Settings
settings = Settings()

# Créer l'engine async
engine = create_async_engine(
    settings.database_url,
    echo=False,  # Mettre à True pour debug SQL
    poolclass=NullPool,  # Pas de pool pour async
    future=True,
    pool_pre_ping=True,  # Vérifier la connexion avant utilisation
)

# Session factory async
AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=True,  # Expirer les objets après commit pour forcer le refresh
    autocommit=False,
    autoflush=False,
)

# Base pour les modèles
Base = declarative_base()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency pour FastAPI - Retourne une session async
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db():
    """
    Initialise la base de données (création des tables)
    """
    import logging
    logger = logging.getLogger(__name__)
    logger.info("🔍 Début de l'initialisation de la base de données...")
    logger.info(f"🔍 URL de connexion: {settings.database_url}")
    
    # Vérifier Base.metadata avant import
    logger.info(f"🔍 Tables dans metadata AVANT import: {list(Base.metadata.tables.keys())}")
    logger.info(f"🔍 ID de Base: {id(Base)}")
    
    # Importer les modèles pour qu'ils soient enregistrés dans Base.metadata
    # Cette importation doit se faire AVANT create_all()
    metadata_to_use = None
    try:
        logger.info("🔍 Import des modèles...")
        from projet.sqlalchemy.models import Projet, HistoriqueChangement  # noqa: F401
        logger.info("✅ Modèles importés avec succès")
        
        # Vérifier que les modèles utilisent la même instance de Base
        from projet.sqlalchemy.models import Base as ModelsBase
        
        if ModelsBase is not Base:
            logger.warning(f"⚠️ Les modèles utilisent une instance DIFFÉRENTE de Base!")
            logger.warning(f"   Base dans config_postgres (ID): {id(Base)}")
            logger.warning(f"   Base dans models (ID): {id(ModelsBase)}")
            logger.warning(f"   Tables dans Base (config_postgres): {list(Base.metadata.tables.keys())}")
            logger.warning(f"   Tables dans ModelsBase: {list(ModelsBase.metadata.tables.keys())}")
            logger.info("✅ Solution: Utilisation de ModelsBase.metadata.create_all() pour créer les tables")
            # Utiliser ModelsBase.metadata au lieu de Base.metadata
            metadata_to_use = ModelsBase.metadata
        else:
            logger.info(f"✅ Les modèles utilisent la même instance de Base (ID: {id(Base)})")
            metadata_to_use = Base.metadata
        
        logger.info(f"🔍 Tables détectées dans metadata à utiliser: {list(metadata_to_use.tables.keys())}")
        
        if not metadata_to_use.tables:
            logger.error("❌ CRITIQUE: Aucune table détectée dans metadata!")
            logger.error("   Les modèles ne sont pas enregistrés.")
            raise RuntimeError("Aucune table détectée dans metadata. Les modèles ne sont pas enregistrés.")
    except ImportError as e:
        logger.error(f"❌ Impossible d'importer les modèles: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise
    
    if metadata_to_use is None:
        raise RuntimeError("metadata_to_use n'a pas été défini. Impossible de créer les tables.")
    
    try:
        logger.info("🔍 Test de connexion à la base de données...")
        async with engine.connect() as test_conn:
            await test_conn.execute(text("SELECT 1"))
        logger.info("✅ Connexion à la base de données réussie")
        
        # Créer les schémas nécessaires avant de créer les tables
        logger.info("🔍 Création des schémas...")
        async with engine.begin() as conn:
            # Créer le schéma "Acceuil" s'il n'existe pas
            await conn.execute(text('CREATE SCHEMA IF NOT EXISTS "Acceuil"'))
            logger.info("✅ Schéma 'Acceuil' créé ou existe déjà")
            
            # Créer le schéma "foncier" s'il n'existe pas
            await conn.execute(text('CREATE SCHEMA IF NOT EXISTS "foncier"'))
            logger.info("✅ Schéma 'foncier' créé ou existe déjà")
        
        logger.info("🔍 Création des tables dans la base de données...")
        async with engine.begin() as conn:
            await conn.run_sync(metadata_to_use.create_all)
        logger.info("✅ Tables créées avec succès dans la base de données")
        logger.info(f"🔍 Tables créées: {list(metadata_to_use.tables.keys())}")
    except Exception as e:
        logger.error(f"❌ Erreur lors de la création des tables: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise


async def reset_database():
    """
    Réinitialise complètement la base de données (supprime et recrée le schéma et les tables)
    ATTENTION: Supprime toutes les données existantes!
    """
    import logging
    import os
    logger = logging.getLogger(__name__)
    
    # Vérifier la variable d'environnement
    reset_db = os.getenv("RESET_DB", "false").lower() == "true"
    
    if not reset_db:
        logger.info("RESET_DB n'est pas activé, pas de réinitialisation")
        return
    
    logger.warning("⚠️ RESET_DB=true détecté - Réinitialisation complète de la base de données...")
    logger.warning("⚠️ TOUTES LES DONNÉES SERONT SUPPRIMÉES!")
    
    try:
        # Importer les modèles pour obtenir le metadata
        from projet.sqlalchemy.models import Projet, HistoriqueChangement  # noqa: F401
        from projet.sqlalchemy.models import Base as ModelsBase
        
        metadata_to_use = ModelsBase.metadata if ModelsBase is not Base else Base.metadata
        
        async with engine.begin() as conn:
            # Supprimer le schéma "Acceuil" et toutes ses tables (CASCADE supprime tout)
            logger.info("Suppression du schéma Acceuil et de toutes ses tables...")
            await conn.execute(text('DROP SCHEMA IF EXISTS "Acceuil" CASCADE'))
            logger.info("Schéma Acceuil supprimé")
            
            # Recréer le schéma
            logger.info("Création du schéma Acceuil...")
            await conn.execute(text('CREATE SCHEMA IF NOT EXISTS "Acceuil"'))
            logger.info("Schéma Acceuil créé")
            
            # Recréer toutes les tables avec la nouvelle structure
            logger.info("Création des tables avec la nouvelle structure...")
            await conn.run_sync(metadata_to_use.create_all)
            logger.info("Tables créées avec succès")
        
        logger.info("✅ Réinitialisation de la base de données terminée avec succès")
    except Exception as e:
        logger.error(f"❌ Erreur lors de la réinitialisation: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise
