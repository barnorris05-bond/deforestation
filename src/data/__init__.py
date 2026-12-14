"""Data ingestion: EuroSAT taxonomy, stratified manifests, leakage audits."""

from src.data.split import (
    ANTHROPOGENIC_CLASSES,
    CLASS_TO_IDX,
    EUROSAT_CLASSES,
    IDX_TO_CLASS,
    audit_manifests,
    build_stratified_splits,
    load_manifest,
)

__all__ = [
    "EUROSAT_CLASSES",
    "CLASS_TO_IDX",
    "IDX_TO_CLASS",
    "ANTHROPOGENIC_CLASSES",
    "build_stratified_splits",
    "load_manifest",
    "audit_manifests",
]
