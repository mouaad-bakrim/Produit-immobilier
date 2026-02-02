"""
Migration : Supprimer la colonne motif de la table projets
Le motif doit etre uniquement dans historique_changements

Date: 2025-01-XX
IMPORTANT: Ne pas supprimer ce fichier

Usage:
    python migrations/remove_motif_from_projets.py
"""
import asyncio
import sys
import os
from sqlalchemy import text

# Ajouter le chemin parent pour les imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config.config_postgres import engine


async def migrate():
    """Execute la migration"""
    print("Debut de la migration...")
    
    async with engine.begin() as conn:
        try:
            # Supprimer la colonne motif de la table projets
            print("Suppression de la colonne 'motif' de la table projets...")
            
            drop_column_query = text("""
                ALTER TABLE "Acceuil".projets 
                    DROP COLUMN IF EXISTS motif;
            """)
            
            await conn.execute(drop_column_query)
            print("Colonne 'motif' supprimee avec succes")
            
            # Verification
            print("Verification des colonnes restantes...")
            check_query = text("""
                SELECT column_name 
                FROM information_schema.columns 
                WHERE table_schema = 'Acceuil' 
                AND table_name = 'projets'
                ORDER BY ordinal_position;
            """)
            
            result = await conn.execute(check_query)
            columns = result.fetchall()
            
            print("Colonnes restantes dans 'Acceuil.projets':")
            for col in columns:
                print(f"   - {col[0]}")
            
            print("\nMigration terminee avec succes!")
            
        except Exception as e:
            print(f"\nErreur lors de la migration: {e}")
            import traceback
            traceback.print_exc()
            raise


if __name__ == "__main__":
    asyncio.run(migrate())
