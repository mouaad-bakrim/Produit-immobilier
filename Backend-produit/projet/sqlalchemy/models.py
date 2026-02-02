"""
Modèles SQLAlchemy pour le module Projet
"""
from __future__ import annotations
import datetime
from sqlalchemy import Integer, String, DateTime, func, DECIMAL, Text, ForeignKey
from sqlalchemy.orm import relationship, Mapped, mapped_column
from typing import Optional, List, TYPE_CHECKING

# Importer Base depuis config_postgres
from config.config_postgres import Base

if TYPE_CHECKING:
    from foncier.sqlalchemy.models import Foncier  # noqa: F401


class Projet(Base):
    __tablename__ = "projets"
    __table_args__ = {"schema": "Acceuil"}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nom: Mapped[str] = mapped_column(String, nullable=False)
    statut: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    
    quartier: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    type_developpement: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)  # "gh" ou "lot"
    superficie: Mapped[Optional[float]] = mapped_column(DECIMAL(15, 2), nullable=True)
    unite_superficie: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)  # "m2" ou "hec"
    
    # Relation avec l'historique des changements
    historique_changements: Mapped[List["HistoriqueChangement"]] = relationship(
        "HistoriqueChangement", back_populates="projet", cascade="all, delete-orphan"
    )
    
    # Relation avec les fonciers
    fonciers: Mapped[List["Foncier"]] = relationship(
        "Foncier", back_populates="projet", cascade="all, delete-orphan"
    )


class HistoriqueChangement(Base):
    __tablename__ = "historique_changements_statut"
    __table_args__ = {"schema": "Acceuil"}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    projet_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Acceuil.projets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ancien_statut: Mapped[str] = mapped_column(String(50), nullable=False)
    nouveau_statut: Mapped[str] = mapped_column(String(50), nullable=False)
    motif: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    document_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    date_changement: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relation avec Projet
    projet: Mapped["Projet"] = relationship("Projet", back_populates="historique_changements")
