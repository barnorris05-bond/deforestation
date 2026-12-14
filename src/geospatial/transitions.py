"""Bi-temporal post-classification change detection (Section 11.2-11.3)."""

from __future__ import annotations

from collections.abc import Iterable, Sequence

import numpy as np

from src.data.split import ANTHROPOGENIC_CLASSES, CLASS_TO_IDX, EUROSAT_CLASSES, FOREST_IDX

ANTHROPOGENIC_INDICES: list[int] = sorted(CLASS_TO_IDX[name] for name in ANTHROPOGENIC_CLASSES)
WATER_INDICES: list[int] = [CLASS_TO_IDX["River"], CLASS_TO_IDX["SeaLake"]]
AMBIGUOUS_INDICES: list[int] = [CLASS_TO_IDX["HerbaceousVegetation"]]


def transition_matrix(
    classes_t1: Sequence[int], classes_t2: Sequence[int], num_classes: int = 10
) -> np.ndarray:
    """Count matrix ``M[i, j]`` = tiles that were class ``i`` then class ``j``."""
    t1 = np.asarray(classes_t1).astype(np.int64).reshape(-1)
    t2 = np.asarray(classes_t2).astype(np.int64).reshape(-1)
    if t1.shape != t2.shape:
        raise ValueError("class arrays must have equal length")
    matrix = np.zeros((num_classes, num_classes), dtype=np.int64)
    np.add.at(matrix, (t1, t2), 1)
    return matrix


def area_matrix(matrix: np.ndarray, tile_ha: float = 40.96) -> np.ndarray:
    """Convert a count matrix to hectares."""
    return np.asarray(matrix, dtype=np.float64) * float(tile_ha)


def change_score(prob_forest_t1: np.ndarray, probs_t2: np.ndarray) -> np.ndarray:
    """``S = p(Forest at T1) * sum_{c in anthropogenic} p(c at T2)`` in [0, 1]."""
    probs_t2 = np.asarray(probs_t2, dtype=np.float64)
    forest = np.asarray(prob_forest_t1, dtype=np.float64).reshape(-1)
    if probs_t2.ndim != 2:
        raise ValueError("probs_t2 must be (N, C)")
    anthro = probs_t2[:, ANTHROPOGENIC_INDICES].sum(axis=1)
    return np.clip(forest * anthro, 0.0, 1.0)


def deforestation_rule(
    probs_t1: np.ndarray,
    probs_t2: np.ndarray,
    conf_threshold: float = 0.70,
) -> dict[str, np.ndarray]:
    """Apply the three-condition deforestation rule to per-tile probabilities.

    Returns the binary anthropogenic-deforestation flag, the raw Forest->anthro
    flag, the change score, and a transition category for ambiguous cases.
    """
    p1 = np.atleast_2d(np.asarray(probs_t1, dtype=np.float64))
    p2 = np.atleast_2d(np.asarray(probs_t2, dtype=np.float64))
    if p1.shape != p2.shape:
        raise ValueError("probs_t1 and probs_t2 must have the same shape")

    c1, c2 = p1.argmax(axis=1), p2.argmax(axis=1)
    conf1, conf2 = p1.max(axis=1), p2.max(axis=1)
    forest_t1 = (c1 == FOREST_IDX) & (conf1 >= conf_threshold)
    anthro_t2 = np.isin(c2, ANTHROPOGENIC_INDICES) & (conf2 >= conf_threshold)
    raw = (c1 == FOREST_IDX) & np.isin(c2, ANTHROPOGENIC_INDICES)

    water = np.isin(c2, WATER_INDICES)
    ambiguous = np.isin(c2, AMBIGUOUS_INDICES)
    category = np.full(c1.shape, "", dtype=object)
    category[forest_t1 & anthro_t2] = "anthropogenic_deforestation"
    category[raw & ~anthro_t2] = "low_confidence_conversion"
    category[forest_t1 & water] = "non_anthropogenic_water"
    category[forest_t1 & ambiguous] = "ambiguous_vegetation"
    category = np.where(category == "", "stable_or_other", category)

    return {
        "deforestation": (forest_t1 & anthro_t2).astype(np.int8),
        "forest_to_anthropogenic": raw.astype(np.int8),
        "change_score": change_score(p1[:, FOREST_IDX], p2),
        "class_t1": c1,
        "class_t2": c2,
        "category": category,
    }


def transition_table(
    classes_t1: Sequence[int],
    classes_t2: Sequence[int],
    tile_ha: float = 40.96,
    min_count: int = 1,
) -> list[dict[str, object]]:
    """Readable list of transitions with counts, areas and driver labels."""
    matrix = transition_matrix(classes_t1, classes_t2)
    areas = area_matrix(matrix, tile_ha)
    rows: list[dict[str, object]] = []
    for i in range(matrix.shape[0]):
        for j in range(matrix.shape[1]):
            if matrix[i, j] >= max(min_count, 1):
                rows.append(
                    {
                        "from_class": EUROSAT_CLASSES[i],
                        "to_class": EUROSAT_CLASSES[j],
                        "count": int(matrix[i, j]),
                        "area_ha": float(areas[i, j]),
                        "is_anthropogenic_conversion": bool(
                            i == FOREST_IDX and j in ANTHROPOGENIC_INDICES
                        ),
                    }
                )
    return rows


def deforestation_area_ha(classes_t1: Sequence[int], classes_t2: Sequence[int], tile_ha: float = 40.96) -> float:
    """Area of Forest -> anthropogenic transitions in hectares."""
    t1 = np.asarray(classes_t1).reshape(-1)
    t2 = np.asarray(classes_t2).reshape(-1)
    mask = (t1 == FOREST_IDX) & np.isin(t2, ANTHROPOGENIC_INDICES)
    return float(mask.sum() * tile_ha)


def transition_matrix_normalized(matrix: np.ndarray) -> np.ndarray:
    """Row-normalized transition probabilities (rows sum to 1, or 0 if empty)."""
    matrix = np.asarray(matrix, dtype=np.float64)
    totals = matrix.sum(axis=1, keepdims=True)
    return np.divide(matrix, totals, out=np.zeros_like(matrix), where=totals > 0)


def driver_breakdown(classes_t1: Sequence[int], classes_t2: Sequence[int]) -> dict[str, int]:
    """Counts of Forest -> each anthropogenic driver."""
    t1 = np.asarray(classes_t1).reshape(-1)
    t2 = np.asarray(classes_t2).reshape(-1)
    mask = t1 == FOREST_IDX
    counts = np.bincount(t2[mask], minlength=len(EUROSAT_CLASSES))
    return {name: int(counts[idx]) for idx, name in enumerate(EUROSAT_CLASSES) if idx in ANTHROPOGENIC_INDICES}


def persistent_forest(classes_t1: Sequence[int], classes_t2: Sequence[int]) -> np.ndarray:
    return (np.asarray(classes_t1) == FOREST_IDX) & (np.asarray(classes_t2) == FOREST_IDX)


def iter_anthropogenic_alternatives() -> Iterable[str]:
    for name in EUROSAT_CLASSES:
        if name in ANTHROPOGENIC_CLASSES:
            yield name
