"""TDD gate: stratified 80/10/10 splitting, no leakage, determinism."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from src.data.split import (
    EUROSAT_CLASSES,
    audit_manifests,
    build_stratified_splits,
    load_manifest,
    manifest_summary,
)


def test_split_sizes_follow_ratios(manifests):
    total = sum(len(df) for df in manifests.values())
    assert total == 120
    assert len(manifests["train"]) == 96
    assert len(manifests["val"]) == 12
    assert len(manifests["test"]) == 12


def test_no_filepath_leakage(manifests):
    train = set(manifests["train"]["filepath"])
    val = set(manifests["val"]["filepath"])
    test = set(manifests["test"]["filepath"])
    assert not train & val
    assert not train & test
    assert not val & test
    assert len(train | val | test) == 120


def test_stratification_preserves_class_balance(manifests):
    expected = 1.0 / len(EUROSAT_CLASSES)
    train_shares = manifests["train"]["class_name"].value_counts(normalize=True)
    assert np.allclose(train_shares.to_numpy(), expected, atol=0.02)
    # Small validation/test splits can only hold 1-2 images per class.
    for split in ("val", "test"):
        counts = manifests[split]["class_name"].value_counts()
        assert counts.between(1, 2).all(), split


def test_class_coverage_in_every_split(manifests):
    for split in ("train", "val", "test"):
        assert manifests[split]["class_name"].nunique() == 10


def test_split_is_reproducible(eurosat_root, tmp_path):
    a = build_stratified_splits(eurosat_root, tmp_path / "a", seed=42, write=False)
    b = build_stratified_splits(eurosat_root, tmp_path / "b", seed=42, write=False)
    for left, right in zip(a, b, strict=True):
        assert left["filepath"].tolist() == right["filepath"].tolist()


def test_different_seed_changes_assignment(eurosat_root, tmp_path):
    a = build_stratified_splits(eurosat_root, tmp_path / "a", seed=1, write=False)
    b = build_stratified_splits(eurosat_root, tmp_path / "b", seed=2, write=False)
    assert a[0]["filepath"].tolist() != b[0]["filepath"].tolist()


def test_invalid_ratios_rejected(eurosat_root, tmp_path):
    with pytest.raises(ValueError):
        build_stratified_splits(eurosat_root, tmp_path, train_ratio=0.5, val_ratio=0.1, test_ratio=0.1)


def test_missing_class_directory_raises(eurosat_root, tmp_path):
    with pytest.raises(FileNotFoundError):
        build_stratified_splits(tmp_path / "empty", tmp_path / "out")


def test_audit_detects_leakage():
    frame = pd.DataFrame({"filepath": ["a", "b"], "class_name": ["Forest", "Forest"], "label": [1, 1]})
    report = audit_manifests(frame, frame.copy(), frame.copy(), strict=False)
    assert report["no_leakage"] is False
    assert report["overlaps"]["train_test"] == 2


def test_manifests_roundtrip(splits_dir):
    df = load_manifest(splits_dir / "test.csv")
    assert {"filepath", "class_name", "label"} <= set(df.columns)
    assert df["label"].between(0, 9).all()


def test_manifest_summary_proportions(manifests):
    summary = manifest_summary(manifests["train"])
    assert len(summary) == 10
    assert np.isclose(summary["proportion"].sum(), 1.0, atol=1e-9)
