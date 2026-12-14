"""TDD gate: McNemar, bootstrap intervals and Moran's I."""

from __future__ import annotations

import numpy as np
import pytest
from scipy import sparse
from scipy.stats import chi2

from src.analysis.statistics import (
    bootstrap_ci,
    bootstrap_total_area,
    disagreement_map,
    mcnemar_from_arrays,
    mcnemar_test,
    moran_permutation_test,
    morans_i,
    queen_weights,
    stratified_bootstrap_area,
)


def test_mcnemar_statistic_formula():
    result = mcnemar_test(30, 10)
    expected = (abs(30 - 10) - 1) ** 2 / 40
    assert result["statistic"] == pytest.approx(expected)
    assert result["p_value"] == pytest.approx(chi2.sf(expected, 1))


def test_mcnemar_without_correction():
    result = mcnemar_test(30, 10, continuity_correction=False)
    assert result["statistic"] == pytest.approx(400 / 40)


def test_mcnemar_symmetric_counts_are_not_significant():
    result = mcnemar_test(15, 15)
    # Continuity correction leaves (|0| - 1)^2 / 30 = 1/30, which is not significant.
    assert result["statistic"] == pytest.approx(1 / 30)
    assert result["p_value"] > 0.5


def test_mcnemar_no_discordant_pairs():
    result = mcnemar_test(0, 0)
    assert result["p_value"] == 1.0
    assert result["n_discordant"] == 0


def test_mcnemar_rejects_negative_counts():
    with pytest.raises(ValueError):
        mcnemar_test(-1, 4)


def test_mcnemar_from_arrays():
    dl = [1, 1, 0, 0, 1]
    gfw = [0, 0, 1, 0, 1]
    result = mcnemar_from_arrays(dl, gfw)
    assert result["b"] == 2  # dl only
    assert result["c"] == 1  # gfw only


def test_bootstrap_ci_brackets_estimate():
    rng = np.random.default_rng(0)
    values = rng.normal(loc=5.0, scale=1.0, size=200)
    result = bootstrap_ci(values, n_boot=2000, seed=1)
    assert result["lower"] < result["estimate"] < result["upper"]
    assert result["estimate"] == pytest.approx(values.mean())
    assert result["upper"] - result["lower"] < 1.0


def test_bootstrap_ci_covers_true_mean_most_of_the_time():
    rng = np.random.default_rng(2)
    hits = 0
    trials = 20
    for trial in range(trials):
        sample = rng.normal(loc=2.0, scale=1.0, size=100)
        ci = bootstrap_ci(sample, n_boot=500, confidence=0.95, seed=trial)
        hits += ci["lower"] <= 2.0 <= ci["upper"]
    assert hits >= 16, f"coverage too low: {hits}/{trials}"


def test_bootstrap_requires_data():
    with pytest.raises(ValueError):
        bootstrap_ci([])
    with pytest.raises(ValueError):
        bootstrap_ci([1, 2, 3], n_boot=10)


def test_bootstrap_total_area_scales_tiles():
    areas = [40.96] * 25
    result = bootstrap_total_area(areas, n_boot=500, seed=3)
    assert result["estimate"] == pytest.approx(1024.0)
    assert result["lower"] == pytest.approx(result["upper"])


def test_stratified_bootstrap_expands_stratum_means():
    strata = {"forest": [1.0] * 10, "edge": [1.0] * 5}
    result = stratified_bootstrap_area(strata, n_boot=200, seed=4)
    assert result["estimate"] == pytest.approx(15.0)
    assert result["strata_sizes"] == {"forest": 10, "edge": 5}


def test_queen_weights_degree_of_corner_and_center():
    w = queen_weights((5, 5))
    degrees = np.asarray(w.sum(axis=1)).ravel()
    assert degrees[0] == 3  # corner
    assert degrees[12] == 8  # centre
    assert w.shape == (25, 25)


def test_morans_i_clustered_pattern_is_positive():
    grid = np.zeros((6, 6))
    grid[:3, :] = 1.0
    w = queen_weights(grid.shape)
    result = morans_i(grid.reshape(-1), w)
    assert result["I"] > 0.3
    assert result["p_value"] < 0.01


def test_morans_i_checkerboard_is_negative():
    grid = np.indices((8, 8)).sum(axis=0) % 2
    result = morans_i(grid.reshape(-1), queen_weights(grid.shape))
    assert result["I"] < 0


def test_morans_i_constant_field_is_zero():
    result = morans_i(np.zeros(25), queen_weights((5, 5)))
    assert result["I"] == 0.0
    assert result["p_value"] == 1.0


def test_morans_i_matches_esda():
    libpysal = pytest.importorskip("libpysal")
    esda = pytest.importorskip("esda")

    rng = np.random.default_rng(6)
    grid = rng.random((5, 5))
    w = queen_weights(grid.shape)
    # libpysal row-standardizes by default; compare on the same normalization.
    row_sums = np.asarray(w.sum(axis=1)).ravel()
    w_norm = sparse.diags(1.0 / row_sums) @ w
    ours = morans_i(grid.reshape(-1), w_norm)

    coo = w.tocoo()
    neighbours = {i: [] for i in range(w.shape[0])}
    for row, col in zip(coo.row, coo.col, strict=True):
        neighbours[int(row)].append(int(col))
    wlib = libpysal.weights.W(neighbours, silence_warnings=True)
    reference = esda.Moran(grid.reshape(-1), wlib, permutations=0)
    assert ours["I"] == pytest.approx(float(reference.I), abs=1e-9)


def test_moran_permutation_test_runs_and_is_significant():
    grid = np.zeros((5, 5))
    grid[:, :2] = 1.0
    result = moran_permutation_test(grid.reshape(-1), queen_weights(grid.shape), permutations=199, seed=7)
    assert 0.0 < result["p_value"] < 0.1


def test_moran_rejects_shape_mismatch():
    with pytest.raises(ValueError):
        morans_i(np.zeros(10), queen_weights((5, 5)))


def test_disagreement_map():
    assert disagreement_map([1, 0, 1, 1], [1, 1, 0, 1]).tolist() == [0, 1, 1, 0]
