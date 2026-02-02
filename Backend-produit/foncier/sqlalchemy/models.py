"""
Modèles SQLAlchemy pour le module Foncier
"""
from __future__ import annotations
import datetime
from sqlalchemy import Integer, String, DateTime, func, DECIMAL, Date, Text, ForeignKey, JSON
from sqlalchemy.orm import relationship, Mapped, mapped_column
from typing import Optional, List, TYPE_CHECKING

# Importer Base depuis config_postgres
from config.config_postgres import Base

if TYPE_CHECKING:
    from projet.sqlalchemy.models import Projet  # noqa: F401


class Foncier(Base):
    __tablename__ = "foncier"
    __table_args__ = {"schema": "foncier"}

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    google_maps_link: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    surface_m2: Mapped[float] = mapped_column(DECIMAL(15, 2), nullable=False)
    cadastral_plan_path: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # Liste de chemins MinIO
    urbanisme_note_path: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # Liste de chemins MinIO
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    projet_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Acceuil.projets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relations
    projet: Mapped["Projet"] = relationship("Projet", back_populates="fonciers")
    acquisition: Mapped[Optional["Acquisition"]] = relationship(
        "Acquisition", back_populates="foncier", uselist=False, cascade="all, delete-orphan"
    )
    parcels: Mapped[List["Parcelle"]] = relationship(
        "Parcelle", back_populates="foncier", cascade="all, delete-orphan"
    )


class Acquisition(Base):
    __tablename__ = "acquisition"
    __table_args__ = {"schema": "foncier"}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    price_mad: Mapped[float] = mapped_column(DECIMAL(15, 2), nullable=False)
    compromis_date: Mapped[Optional[datetime.date]] = mapped_column(Date, nullable=True)
    foncier_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("foncier.foncier.id", ondelete="CASCADE"), nullable=True, index=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relations
    foncier: Mapped[Optional["Foncier"]] = relationship("Foncier", back_populates="acquisition")
    echeanciers: Mapped[List["Echeancier"]] = relationship(
        "Echeancier", back_populates="acquisition", cascade="all, delete-orphan"
    )


class Echeancier(Base):
    __tablename__ = "echeancier"
    __table_args__ = {"schema": "foncier"}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    duration_months: Mapped[int] = mapped_column(Integer, nullable=False)
    calculated_date: Mapped[Optional[datetime.date]] = mapped_column(Date, nullable=True)
    percentage: Mapped[Optional[float]] = mapped_column(DECIMAL(10, 4), nullable=True)
    amount_mad: Mapped[Optional[float]] = mapped_column(DECIMAL(15, 2), nullable=True)
    acquisition_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("foncier.acquisition.id", ondelete="CASCADE"), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relations
    acquisition: Mapped[Optional["Acquisition"]] = relationship("Acquisition", back_populates="echeanciers")


class Parcelle(Base):
    __tablename__ = "parcelle"
    __table_args__ = {"schema": "foncier"}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    parcel_number: Mapped[int] = mapped_column(Integer, nullable=False)
    parcel_reference: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)  # Ex: "9hdh_d12"
    legal_type: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    property_certificate_path: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # Liste de chemins MinIO
    foncier_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("foncier.foncier.id", ondelete="CASCADE"), nullable=True, index=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relations
    foncier: Mapped[Optional["Foncier"]] = relationship("Foncier", back_populates="parcels")
