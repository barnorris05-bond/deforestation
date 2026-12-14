"""TDD gate: transition matrix, area conversion and the deforestation rule."""

from __future__ import annotations

import numpy as np
import pytest

from src.data.split import CLASS_TO_IDX, EUROSAT_CLASSES
from src.geospatial.transitions import (
    area_matrix,
    change_score,
    deforestation_area_ha,
    deforestation_rule,
    driver_breakdown,
    persistent_forest,
    transition_matrix,
    transition_matrix_normalized,
    transition_table,
)


def test_transition_matrix_counts():
    t1 = [1, 1, 0, 1]
    t2 = [0, 1, 0, 5]
    matrix = transition_matrix(t1, t2)
    assert matrix.shape == (10, 10)
    assert matrix.sum() == 4
    assert matrix[1, 0] == 1  # Forest -> AnnualCrop
    assert matrix[1, 1] == 1
    assert matrix[0, 0] == 1
    assert matrix[1, 5] == 1  # Forest -> Pasture


def test_transition_matrix_length_mismatch():
    with pytest.raises(ValueError):
        transition_matrix([1, 2], [1])


def test_area_matrix_uses_40_96_hectares():
    matrix = np.zeros((10, 10), dtype=int)
    matrix[1, 5] = 3
    areas = area_matrix(matrix, tile_ha=40.96)
    assert areas[1, 5] == pytest.approx(122.88)
    assert areas.sum() == pytest.approx(122.88)


def test_row_normalized_matrix_sums_to_one():
    matrix = np.array([[2, 2, 0], [0, 0, 0], [1, 0, 3]])
    norm = transition_matrix_normalized(matrix)
    assert np.allclose(norm[0].sum(), 1.0)
    assert np.allclose(norm[1], 0.0)
    assert np.allclose(norm[2].sum(), 1.0)


def test_deforestation_rule_flags_high_confidence_conversion():
    t1 = np.zeros((1, 10))
    t1[0, CLASS_TO_IDX["Forest"]] = 0.9
    t1[0, CLASS_TO_IDX["River"]] = 0.1
    t2 = np.zeros((1, 10))
    t2[0, CLASS_TO_IDX["Pasture"]] = 0.85
    t2[0, CLASS_TO_IDX["Forest"]] = 0.15
    result = deforestation_rule(t1, t2, conf_threshold=0.7)
    assert result["deforestation"][0] == 1
    assert result["category"][0] == "anthropogenic_deforestation"
    assert 0.0 <= result["change_score"][0] <= 1.0


def test_deforestation_rule_respects_confidence_threshold():
    t1 = np.zeros((1, 10))
    t1[0, CLASS_TO_IDX["Forest"]] = 0.55
    t1[0, CLASS_TO_IDX["SeaLake"]] = 0.45
    t2 = np.zeros((1, 10))
    t2[0, CLASS_TO_IDX["AnnualCrop"]] = 0.6
    result = deforestation_rule(t1, t2, conf_threshold=0.70)
    assert result["deforestation"][0] == 0
    assert result["forest_to_anthropogenic"][0] == 1
    assert result["category"][0] == "low_confidence_conversion"


def test_water_transition_is_not_anthropogenic():
    t1 = np.zeros((1, 10))
    t1[0, CLASS_TO_IDX["Forest"]] = 0.95
    t2 = np.zeros((1, 10))
    t2[0, CLASS_TO_IDX["SeaLake"]] = 0.9
    result = deforestation_rule(t1, t2)
    assert result["deforestation"][0] == 0
    assert result["category"][0] == "non_anthropogenic_water"


def test_ambiguation_of_herbaceous_transition():
    t1 = np.zeros((1, 10))
    t1[0, CLASS_TO_IDX["Forest"]] = 0.9
    t2 = np.zeros((1, 10))
    t2[0, CLASS_TO_IDX["HerbaceousVegetation"]] = 0.8
    result = deforestation_rule(t1, t2)
    assert result["deforestation"][0] == 0
    assert result["category"][0] == "ambiguous_vegetation"


def test_non_forest_baseline_never_flags():
    t1 = np.zeros((1, 10))
    t1[0, CLASS_TO_IDX["Pasture"]] = 0.9
    t2 = np.zeros((1, 10))
    t2[0, CLASS_TO_IDX["Residential"]] = 0.9
    assert deforestation_rule(t1, t2)["deforestation"][0] == 0


def test_change_score_formula():
    p1 = np.array([0.8])
    p2 = np.zeros((1, 10))
    p2[0, CLASS_TO_IDX["Pasture"]] = 0.5
    p2[0, CLASS_TO_IDX["AnnualCrop"]] = 0.3
    assert change_score(p1, p2)[0] == pytest.approx(0.8 * 0.8)


def test_change_score_is_clipped():
    p1 = np.array([1.5])
    p2 = np.zeros((1, 10))
    p2[0, CLASS_TO_IDX["Pasture"]] = 1.0
    assert 0.0 <= change_score(p1, p2)[0] <= 1.0


def test_transition_matrix_shape_mismatch_raises():
    with pytest.raises(ValueError):
        deforestation_rule(np.zeros((2, 10)), np.zeros((3, 10)))


def test_deforestation_area_and_drivers():
    t1 = [1, 1, 1, 0]
    t2 = [5, 0, 1, 0]
    assert deforestation_area_ha(t1, t2) == pytest.approx(81.92)
    drivers = driver_breakdown(t1, t2)
    assert drivers["Pasture"] == 1
    assert drivers["AnnualCrop"] == 1
    assert sum(drivers.values()) == 2


def test_persistent_forest_mask():
    mask = persistent_forest([1, 1, 0], [1, 5, 1])
    assert mask.tolist() == [True, False, False]


def test_transition_table_has_named_classes():
    rows = transition_table([1], [5], min_count=1)
    assert len(rows) == 1
    assert rows[0]["from_class"] == EUROSAT_CLASSES[1] == "Forest"
    assert rows[0]["to_class"] == "Pasture"
    assert rows[0]["is_anthropogenic_conversion"] is True
    assert rows[0]["area_ha"] == pytest.approx(40.96)
