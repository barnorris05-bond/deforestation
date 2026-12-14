"""McNemar's test, bootstrap confidence intervals and Moran's I (Section 13).

All functions take plain arrays or a SciPy sparse weight matrix, so they run
identically on the synthetic test fixtures and on a real Rondonia landscape.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence

import numpy as np
from scipy import sparse
from scipy.stats import chi2, norm


# --------------------------------------------------------------------------- #
# McNemar's paired test
# --------------------------------------------------------------------------- #
def mcnemar_test(
    b: int,
    c: int,
    continuity_correction: bool = True,
) -> dict[str, float]:
    """Paired discordance test.

    ``b`` is the count where only the model flags loss (Q3), ``c`` where only the
    benchmark flags loss (Q2). Under H0 the two discordant rates are equal.
    """
    b, c = int(b), int(c)
    if b < 0 or c < 0:
        raise ValueError("b and c must be non-negative counts")
    n = b + c
    if n == 0:
        return {"statistic": 0.0, "p_value": 1.0, "dof": 1, "b": b, "c": c, "n_discordant": 0}
    statistic = (abs(b - c) - 1) ** 2 / n if continuity_correction else (b - c) ** 2 / n
    statistic = max(statistic, 0.0)
    return {
        "statistic": float(statistic),
        "p_value": float(chi2.sf(statistic, df=1)),
        "dof": 1,
        "b": b,
        "c": c,
        "n_discordant": n,
    }


def mcnemar_from_arrays(dl: np.ndarray | Sequence[int], gfw: np.ndarray | Sequence[int]) -> dict[str, float]:
    model = np.asarray(dl).astype(int).reshape(-1)
    reference = np.asarray(gfw).astype(int).reshape(-1)
    if model.shape != reference.shape:
        raise ValueError("dl and gfw must have the same length")
    b = int(np.sum((model == 1) & (reference == 0)))
    c = int(np.sum((model == 0) & (reference == 1)))
    return mcnemar_test(b, c)


# --------------------------------------------------------------------------- #
# Bootstrap confidence intervals
# --------------------------------------------------------------------------- #
def bootstrap_ci(
    values: np.ndarray | Sequence[float],
    statistic: Callable[[np.ndarray], float] = np.mean,
    n_boot: int = 10_000,
    confidence: float = 0.95,
    seed: int = 42,
) -> dict[str, float]:
    """Percentile bootstrap CI of ``statistic`` over independent resamples."""
    data = np.asarray(values, dtype=np.float64).reshape(-1)
    if data.size == 0:
        raise ValueError("values must not be empty")
    if not 0.0 < confidence < 1.0:
        raise ValueError("confidence must be in (0, 1)")
    if n_boot < 100:
        raise ValueError("n_boot should be at least 100")

    rng = np.random.default_rng(seed)
    idx = rng.integers(0, data.size, size=(n_boot, data.size))
    samples = np.array([statistic(data[row]) for row in idx], dtype=np.float64)
    alpha = (1.0 - confidence) / 2.0
    lower, upper = np.quantile(samples, [alpha, 1.0 - alpha])
    return {
        "estimate": float(statistic(data)),
        "lower": float(lower),
        "upper": float(upper),
        "std_error": float(samples.std(ddof=1)),
        "confidence": float(confidence),
        "n_boot": int(n_boot),
        "n_samples": int(data.size),
    }


def bootstrap_total_area(
    tile_areas_ha: np.ndarray | Sequence[float],
    n_boot: int = 10_000,
    confidence: float = 0.95,
    seed: int = 42,
) -> dict[str, float]:
    """Bootstrap CI for a summed deforestation area in hectares."""
    areas = np.asarray(tile_areas_ha, dtype=np.float64).reshape(-1)
    return bootstrap_ci(areas, statistic=np.sum, n_boot=n_boot, confidence=confidence, seed=seed)


def stratified_bootstrap_area(
    strata: dict[str, Sequence[float]],
    n_boot: int = 10_000,
    confidence: float = 0.95,
    seed: int = 42,
) -> dict[str, object]:
    """Stratified bootstrap of a total area (Olofsson et al., 2014 style).

    Each stratum is resampled independently with replacement, and the resampled
    stratum means are expanded to the observed stratum sizes.
    """
    if not strata:
        raise ValueError("strata must not be empty")
    rng = np.random.default_rng(seed)
    arrays = {name: np.asarray(vals, dtype=np.float64).reshape(-1) for name, vals in strata.items()}
    for name, arr in arrays.items():
        if arr.size == 0:
            raise ValueError(f"stratum '{name}' is empty")

    totals = np.zeros(n_boot)
    for arr in arrays.values():
        idx = rng.integers(0, arr.size, size=(n_boot, arr.size))
        totals += arr[idx].mean(axis=1) * arr.size
    alpha = (1.0 - confidence) / 2.0
    lower, upper = np.quantile(totals, [alpha, 1.0 - alpha])
    point = float(sum(arr.mean() * arr.size for arr in arrays.values()))
    return {
        "estimate": point,
        "lower": float(lower),
        "upper": float(upper),
        "confidence": float(confidence),
        "n_boot": int(n_boot),
        "strata_sizes": {name: int(arr.size) for name, arr in arrays.items()},
    }


# --------------------------------------------------------------------------- #
# Moran's I
# --------------------------------------------------------------------------- #
def queen_weights(shape: tuple[int, int]) -> sparse.csr_matrix:
    """Queen (8-neighbour) contiguity matrix for a raster grid of ``shape``."""
    rows, cols = shape
    if rows <= 0 or cols <= 0:
        raise ValueError("shape must be positive")
    n = rows * cols
    ids = np.arange(n).reshape(rows, cols)
    row_parts: list[np.ndarray] = []
    col_parts: list[np.ndarray] = []
    for dr in (-1, 0, 1):
        for dc in (-1, 0, 1):
            if dr == 0 and dc == 0:
                continue
            r_from = slice(max(0, -dr), rows - max(0, dr))
            c_from = slice(max(0, -dc), cols - max(0, dc))
            r_to = slice(max(0, dr), rows - max(0, -dr))
            c_to = slice(max(0, dc), cols - max(0, -dc))
            row_parts.append(ids[r_from, c_from].ravel())
            col_parts.append(ids[r_to, c_to].ravel())
    row_idx = np.concatenate(row_parts)
    col_idx = np.concatenate(col_parts)
    data = np.ones(row_idx.size)
    return sparse.csr_matrix((data, (row_idx, col_idx)), shape=(n, n))


def _weights_stats(weights: sparse.csr_matrix) -> tuple[float, float, float]:
    w = weights.tocsr().astype(np.float64)
    s0 = float(w.sum())
    s1 = 0.5 * float((w + w.T).power(2).sum())
    row_sums = np.asarray(w.sum(axis=1)).ravel()
    col_sums = np.asarray(w.sum(axis=0)).ravel()
    s2 = float(np.sum((row_sums + col_sums) ** 2))
    return s0, s1, s2


def morans_i(values: np.ndarray, weights: sparse.spmatrix) -> dict[str, float]:
    """Global Moran's I from ``I = (N / S0) * (z' W z) / (z' z)``."""
    vals = np.asarray(values, dtype=np.float64).reshape(-1)
    w = sparse.csr_matrix(weights, dtype=np.float64)
    if w.shape[0] != w.shape[1]:
        raise ValueError("weight matrix must be square")
    if w.shape[0] != vals.size:
        raise ValueError("weight matrix size does not match values")
    n = vals.size
    z = vals - vals.mean()
    denom = float(z @ z)
    if n < 3 or denom < 1e-12:
        return {"I": 0.0, "expected": -1.0 / max(n - 1, 1), "z_score": 0.0, "p_value": 1.0,
                "n": n, "s0": float(w.sum())}
    s0, s1, s2 = _weights_stats(w)
    if s0 <= 0:
        raise ValueError("weight matrix must have at least one non-zero entry")
    observed = (n / s0) * float(z @ (w @ z)) / denom
    expected = -1.0 / (n - 1)
    var = (n * n * s1 - n * s2 + 3 * s0 * s0) / ((n * n - 1) * s0 * s0) - expected**2
    z_score = (observed - expected) / np.sqrt(var) if var > 0 else 0.0
    return {
        "I": float(observed),
        "expected": float(expected),
        "z_score": float(z_score),
        "p_value": float(2.0 * norm.sf(abs(z_score))),
        "n": int(n),
        "s0": float(s0),
    }


def moran_permutation_test(
    values: np.ndarray,
    weights: sparse.spmatrix,
    permutations: int = 999,
    seed: int = 42,
) -> dict[str, float]:
    """Free-permutation pseudo p-value for Moran's I (one-sided, positive)."""
    vals = np.asarray(values, dtype=np.float64).reshape(-1)
    observed = morans_i(vals, weights)["I"]
    rng = np.random.default_rng(seed)
    count = 0
    for _ in range(permutations):
        permuted = rng.permutation(vals)
        if morans_i(permuted, weights)["I"] >= observed:
            count += 1
    p_value = (count + 1) / (permutations + 1)
    return {"I": observed, "p_value": float(p_value), "permutations": int(permutations)}


def disagreement_map(dl: np.ndarray | Sequence[int], gfw: np.ndarray | Sequence[int]) -> np.ndarray:
    """Binary disagreement ``D = |dl - gfw|`` used for Moran's I."""
    model = np.asarray(dl).astype(int).reshape(-1)
    reference = np.asarray(gfw).astype(int).reshape(-1)
    if model.shape != reference.shape:
        raise ValueError("dl and gfw must have the same length")
    return np.abs(model - reference)
