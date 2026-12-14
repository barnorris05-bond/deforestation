"""TDD gate: ECE formula, binning, and temperature scaling behaviour."""

from __future__ import annotations

import numpy as np
import pytest

from src.evaluation.calibration import (
    apply_temperature,
    calibration_report,
    expected_calibration_error,
    fit_temperature,
    negative_log_likelihood,
    reliability_diagram_data,
    softmax,
)


def test_ece_perfect_calibration_is_zero():
    # 10-class uniform prediction with exactly 10% accuracy: confidence == accuracy.
    probs = np.full((100, 10), 0.1)
    targets = np.zeros(100, dtype=int)
    targets[:10] = 0
    targets[10:] = np.arange(1, 10).repeat(10)
    assert expected_calibration_error(probs, targets, n_bins=5) == pytest.approx(0.0, abs=1e-9)


def test_ece_closed_form_two_bins():
    # Bin 0: confidence 0.4 but wrong. Bin 1: confidence 0.8 and correct.
    probs = np.array([[0.4, 0.3, 0.3], [0.05, 0.8, 0.15]])
    targets = np.array([2, 1])
    conf, acc, count = reliability_diagram_data(probs, targets, n_bins=2)
    assert count.tolist() == [1, 1]
    expected = (abs(0.0 - 0.4) + abs(1.0 - 0.8)) / 2
    assert expected_calibration_error(probs, targets, n_bins=2) == pytest.approx(expected)


def test_ece_bin_counts_sum_to_n():
    rng = np.random.default_rng(0)
    probs = softmax(rng.normal(size=(137, 10)))
    targets = rng.integers(0, 10, size=137)
    _, _, counts = reliability_diagram_data(probs, targets, n_bins=15)
    assert counts.sum() == 137


def test_ece_overconfident_model_is_positive():
    rng = np.random.default_rng(1)
    n = 500
    targets = rng.integers(0, 10, size=n)
    logits = np.full((n, 10), -3.0)
    logits[np.arange(n), targets] = 3.0
    wrong = rng.random(n) < 0.3  # corrupt 30% of targets
    targets = np.where(wrong, (targets + 1) % 10, targets)
    probs = softmax(logits)
    assert expected_calibration_error(probs, targets, 15) > 0.15


def test_temperature_scaling_preserves_argmax():
    rng = np.random.default_rng(2)
    logits = rng.normal(size=(64, 10))
    for temperature in (0.5, 0.9, 1.0, 2.0, 5.0):
        assert np.array_equal(
            softmax(logits).argmax(axis=1), apply_temperature(logits, temperature).argmax(axis=1)
        )


def test_fit_temperature_reduces_nll_for_overconfident_logits():
    rng = np.random.default_rng(3)
    n = 800
    targets = rng.integers(0, 10, size=n)
    logits = np.full((n, 10), -4.0)
    logits[np.arange(n), targets] = 4.0
    targets = np.where(rng.random(n) < 0.35, (targets + 1) % 10, targets)
    temperature = fit_temperature(logits, targets)
    assert temperature > 1.0
    assert negative_log_likelihood(logits / temperature, targets) < negative_log_likelihood(logits, targets)
    assert expected_calibration_error(softmax(logits / temperature), targets) <= expected_calibration_error(
        softmax(logits), targets
    )


def test_fit_temperature_sharpens_underconfident_logits():
    rng = np.random.default_rng(4)
    n = 600
    targets = rng.integers(0, 10, size=n)
    logits = np.full((n, 10), 0.0)
    logits[np.arange(n), targets] = 0.15
    temperature = fit_temperature(logits, targets)
    assert temperature < 1.0


def test_calibration_report_keys():
    rng = np.random.default_rng(5)
    targets = rng.integers(0, 10, size=200)
    logits = rng.normal(size=(200, 10))
    report = calibration_report(logits, targets)
    for key in ("temperature", "ece_before", "ece_after", "nll_before", "nll_after", "accuracy_before"):
        assert key in report
    assert report["temperature"] > 0
    assert report["accuracy_before"] == pytest.approx(report["accuracy_after"])


def test_invalid_temperature_rejected():
    with pytest.raises(ValueError):
        apply_temperature(np.zeros((2, 3)), 0.0)


def test_invalid_bin_count_rejected():
    with pytest.raises(ValueError):
        reliability_diagram_data(np.zeros((2, 3)), np.zeros(2, dtype=int), n_bins=0)
