"""
Migration : Supprimer les champs "retenu" de la table projets
et migrer les données vers historique_changements.motif

Date: 2025-01-XX
IMPORTANT: Ne pas supprimer ce fichier

Usage:
    python migrations/remove_retenu_fields_and_migrate.py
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
            # Etape 1: Migrer les donnees existantes vers historique_changements.motif
            print("Etape 1: Migration des donnees 'retenu' vers historique_changements.motif...")
            
            migration_query = text("""
                DO $$
                DECLARE
                    projet_record RECORD;
                    motif_text TEXT;
                BEGIN
                    -- Parcourir tous les projets qui ont des donnees "retenu"
                    FOR projet_record IN 
                        SELECT id, vendeur, intermediaire, negociateur, statut_disponibilite, statut
                        FROM "Acceuil".projets
                        WHERE (vendeur IS NOT NULL OR intermediaire IS NOT NULL OR negociateur IS NOT NULL OR statut_disponibilite IS NOT NULL)
                        AND statut = 'retenu'
                    LOOP
                        -- Construire le texte du motif avec les donnees "retenu"
                        motif_text := '';
                        
                        IF projet_record.vendeur IS NOT NULL THEN
                            motif_text := motif_text || 'Vendeur: ' || projet_record.vendeur || E'\\n';
                        END IF;
                        
                        IF projet_record.intermediaire IS NOT NULL THEN
                            motif_text := motif_text || 'Intermediaire: ' || projet_record.intermediaire || E'\\n';
                        END IF;
                        
                        IF projet_record.negociateur IS NOT NULL THEN
                            motif_text := motif_text || 'Negociateur: ' || projet_record.negociateur || E'\\n';
                        END IF;
                        
                        IF projet_record.statut_disponibilite IS NOT NULL THEN
                            motif_text := motif_text || 'Statut disponibilite: ' || projet_record.statut_disponibilite || E'\\n';
                        END IF;
                        
                        -- Mettre a jour ou creer l'entree d'historique la plus recente pour ce projet avec statut "retenu"
                        UPDATE "Acceuil".historique_changements_statut
                        SET motif = COALESCE(motif, '') || E'\\n' || motif_text
                        WHERE projet_id = projet_record.id
                        AND nouveau_statut = 'retenu'
                        AND id = (
                            SELECT id 
                            FROM "Acceuil".historique_changements_statut
                            WHERE projet_id = projet_record.id
                            AND nouveau_statut = 'retenu'
                            ORDER BY date_changement DESC
                            LIMIT 1
                        );
                        
                        -- Si aucune entree d'historique n'existe, en creer une
                        IF NOT FOUND THEN
                            INSERT INTO "Acceuil".historique_changements_statut (
                                projet_id, 
                                ancien_statut, 
                                nouveau_statut, 
                                motif, 
                                date_changement, 
                                created_at
                            )
                            VALUES (
                                projet_record.id,
                                'opportunite',
                                'retenu',
                                motif_text,
                                NOW(),
                                NOW()
                            );
                        END IF;
                    END LOOP;
                END $$;
            """)
            
            await conn.execute(migration_query)
            print("Donnees migrees avec succes")
            
            # Etape 2: Supprimer les colonnes de la table projets
            print("Etape 2: Suppression des colonnes de la table projets...")
            
            drop_columns_query = text("""
                ALTER TABLE "Acceuil".projets 
                    DROP COLUMN IF EXISTS vendeur,
                    DROP COLUMN IF EXISTS intermediaire,
                    DROP COLUMN IF EXISTS negociateur,
                    DROP COLUMN IF EXISTS statut_disponibilite,
                    DROP COLUMN IF EXISTS tri_net_projet,
                    DROP COLUMN IF EXISTS tri_net_actionnaires,
                    DROP COLUMN IF EXISTS tri_actionnaires_apres_carried;
            """)
            
            await conn.execute(drop_columns_query)
            print("Colonnes supprimees avec succes")
            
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
