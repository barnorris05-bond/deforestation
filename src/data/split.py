"""EuroSAT indexing, two-stage stratified splitting and leakage auditing.

Section 5.1 of the methodology: an 80/10/10 split built in two stages, with the
test manifest treated as read-only until the model is locked.
"""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

# Order is fixed: it is the label index used everywhere (model logits, transition matrices).
EUROSAT_CLASSES: list[str] = [
    "AnnualCrop",
    "Forest",
    "HerbaceousVegetation",
    "Highway",
    "Industrial",
    "Pasture",
    "PermanentCrop",
    "Residential",
    "River",
    "SeaLake",
]
CLASS_TO_IDX: dict[str, int] = {name: idx for idx, name in enumerate(EUROSAT_CLASSES)}
IDX_TO_CLASS: dict[int, str] = {idx: name for idx, name in enumerate(EUROSAT_CLASSES)}

# Classes that count as anthropogenic conversion when they follow Forest (Section 11.3).
ANTHROPOGENIC_CLASSES: frozenset[str] = frozenset(
    {"AnnualCrop", "Pasture", "PermanentCrop", "Highway", "Industrial", "Residential"}
)
FOREST_IDX: int = CLASS_TO_IDX["Forest"]

MANIFEST_COLUMNS = ["filepath", "class_name", "label"]


def _index_class_directory(class_dir: Path, class_name: str) -> list[dict[str, object]]:
    records: list[dict[str, object]] = []
    patterns = ("*.jpg", "*.jpeg", "*.png", "*.tif", "*.tiff")
    files: list[Path] = []
    for pattern in patterns:
        files.extend(class_dir.glob(pattern))
    for path in sorted(set(files)):
        records.append(
            {
                "filepath": str(path.resolve()),
                "class_name": class_name,
                "label": CLASS_TO_IDX[class_name],
            }
        )
    return records


def build_stratified_splits(
    eurosat_root: str | Path,
    output_dir: str | Path,
    train_ratio: float = 0.80,
    val_ratio: float = 0.10,
    test_ratio: float = 0.10,
    seed: int = 42,
    write: bool = True,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Index ``eurosat_root`` and write stratified train/val/test CSV manifests.

    Stage 1 splits train from the pooled temporary set; stage 2 halves the
    temporary set so class proportions are preserved in all three manifests.
    """
    root = Path(eurosat_root)
    if not root.is_dir():
        raise FileNotFoundError(f"EuroSAT root not found: {root}")
    if not np.isclose(train_ratio + val_ratio + test_ratio, 1.0):
        raise ValueError("train_ratio + val_ratio + test_ratio must equal 1.0")
    if min(train_ratio, val_ratio, test_ratio) <= 0:
        raise ValueError("Every split ratio must be strictly positive")

    records: list[dict[str, object]] = []
    for class_name in EUROSAT_CLASSES:
        class_dir = root / class_name
        if not class_dir.is_dir():
            raise FileNotFoundError(f"Expected class directory missing: {class_dir}")
        class_records = _index_class_directory(class_dir, class_name)
        if not class_records:
            raise FileNotFoundError(f"No images found in {class_dir}")
        records.extend(class_records)

    df = pd.DataFrame(records, columns=MANIFEST_COLUMNS)
    if df["filepath"].duplicated().any():
        raise ValueError("Duplicate image paths found while indexing EuroSAT")

    temp_size = val_ratio + test_ratio
    train_df, temp_df = train_test_split(
        df, test_size=temp_size, stratify=df["label"], random_state=seed
    )
    val_df, test_df = train_test_split(
        temp_df,
        test_size=test_ratio / temp_size,
        stratify=temp_df["label"],
        random_state=seed,
    )

    train_df = train_df.reset_index(drop=True)
    val_df = val_df.reset_index(drop=True)
    test_df = test_df.reset_index(drop=True)

    audit_manifests(train_df, val_df, test_df, strict=True)

    if write:
        out = Path(output_dir)
        out.mkdir(parents=True, exist_ok=True)
        train_df.to_csv(out / "train.csv", index=False)
        val_df.to_csv(out / "val.csv", index=False)
        (out / "test.csv").write_text(test_df.to_csv(index=False), encoding="utf-8")
    return train_df, val_df, test_df


def load_manifest(path: str | Path) -> pd.DataFrame:
    """Read a split manifest and validate its schema."""
    df = pd.read_csv(path)
    missing = set(MANIFEST_COLUMNS) - set(df.columns)
    if missing:
        raise ValueError(f"Manifest {path} is missing columns: {sorted(missing)}")
    return df


def audit_manifests(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    test_df: pd.DataFrame,
    strict: bool = True,
) -> dict[str, object]:
    """Check for leakage and report per-class counts for each split."""
    sets = {
        "train": set(train_df["filepath"]),
        "val": set(val_df["filepath"]),
        "test": set(test_df["filepath"]),
    }
    overlaps = {
        "train_val": len(sets["train"] & sets["val"]),
        "train_test": len(sets["train"] & sets["test"]),
        "val_test": len(sets["val"] & sets["test"]),
    }
    total = sum(len(s) for s in sets.values())
    leaked = sum(overlaps.values())
    if strict and (leaked > 0 or total != len(sets["train"] | sets["val"] | sets["test"])):
        raise AssertionError(f"Data leakage detected between splits: {overlaps}")

    report = {
        "sizes": {name: len(frame) for name, frame in
                  (("train", train_df), ("val", val_df), ("test", test_df))},
        "overlaps": overlaps,
        "no_leakage": leaked == 0,
    }
    for name, frame in (("train", train_df), ("val", val_df), ("test", test_df)):
        report[f"{name}_class_counts"] = (
            frame["class_name"].value_counts().reindex(EUROSAT_CLASSES, fill_value=0).to_dict()
        )
    return report


def class_weights_from_manifest(df: pd.DataFrame, num_classes: int = 10) -> np.ndarray:
    """Inverse-frequency weights (not used by default; kept for ablations)."""
    counts = np.bincount(df["label"].to_numpy(), minlength=num_classes).astype(np.float64)
    counts[counts == 0] = 1.0
    weights = counts.sum() / (num_classes * counts)
    return weights / weights.mean()


def expected_split_sizes(total: int, ratios: Sequence[float] = (0.8, 0.1, 0.1)) -> tuple[int, int, int]:
    """Deterministic expected sizes, useful in tests and reporting."""
    train = int(round(total * ratios[0]))
    val = int(round(total * ratios[1]))
    test = total - train - val
    return train, val, test


def manifest_summary(df: pd.DataFrame, num_classes: int = 10) -> pd.DataFrame | None:
    """Per-class count table, ordered by label index."""
    if df.empty:
        return None
    counts = df["label"].value_counts().reindex(range(num_classes), fill_value=0).sort_index()
    summary = pd.DataFrame({"label": counts.index, "count": counts.to_numpy()})
    summary["class_name"] = summary["label"].map(IDX_TO_CLASS)
    summary["proportion"] = summary["count"] / summary["count"].sum()
    return summary[["label", "class_name", "count", "proportion"]]
