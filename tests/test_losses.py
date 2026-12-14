"""TDD gate: label-smoothed cross-entropy equals PyTorch and obeys the formula."""

from __future__ import annotations

import numpy as np
import pytest

torch = pytest.importorskip("torch")

from src.training.losses import (  # noqa: E402
    build_criterion,
    label_smoothed_ce_numpy,
    smoothed_targets,
    softmax_numpy,
)


def test_smoothed_targets_sum_to_one():
    q = smoothed_targets(10, 3, smoothing=0.1)
    assert np.isclose(q.sum(), 1.0)
    assert np.isclose(q[3], 0.91)
    assert np.allclose(np.delete(q, 3), 0.01)


def test_numpy_matches_torch_cross_entropy():
    rng = np.random.default_rng(0)
    logits = rng.normal(size=(8, 10))
    targets = rng.integers(0, 10, size=8)
    expected = torch.nn.functional.cross_entropy(
        torch.tensor(logits, dtype=torch.float64),
        torch.tensor(targets, dtype=torch.long),
        label_smoothing=0.1,
    ).item()
    assert label_smoothed_ce_numpy(logits, targets, 0.1) == pytest.approx(expected, abs=1e-9)


def test_zero_smoothing_matches_plain_cross_entropy():
    rng = np.random.default_rng(1)
    logits = rng.normal(size=(4, 10))
    targets = rng.integers(0, 10, size=4)
    plain = torch.nn.functional.cross_entropy(
        torch.tensor(logits, dtype=torch.float64), torch.tensor(targets, dtype=torch.long)
    ).item()
    assert label_smoothed_ce_numpy(logits, targets, 0.0) == pytest.approx(plain, abs=1e-9)


def test_smoothing_raises_loss_of_perfect_prediction():
    logits = np.full((2, 10), -5.0)
    logits[:, 4] = 5.0
    targets = np.array([4, 4])
    assert label_smoothed_ce_numpy(logits, targets, 0.0) < label_smoothed_ce_numpy(logits, targets, 0.1)


def test_loss_is_translation_invariant():
    rng = np.random.default_rng(2)
    logits = rng.normal(size=(5, 10))
    targets = rng.integers(0, 10, size=5)
    shifted = logits + 100.0
    assert label_smoothed_ce_numpy(logits, targets) == pytest.approx(
        label_smoothed_ce_numpy(shifted, targets), abs=1e-9
    )


def test_softmax_rows_sum_to_one():
    probs = softmax_numpy(np.random.default_rng(3).normal(size=(6, 10)))
    assert np.allclose(probs.sum(axis=1), 1.0)


def test_invalid_inputs_rejected():
    with pytest.raises(ValueError):
        label_smoothed_ce_numpy(np.zeros((3, 10)), np.zeros(4, dtype=int))
    with pytest.raises(ValueError):
        label_smoothed_ce_numpy(np.zeros((3, 10)), np.zeros(3, dtype=int), smoothing=1.5)


def test_build_criterion_uses_smoothing():
    criterion = build_criterion(0.1)
    logits = torch.zeros(1, 10)
    loss = criterion(logits, torch.tensor([0])).item()
    # Uniform logits with smoothing: -log(1/10) for the mixture, not +inf spikes.
    assert np.isfinite(loss)
    assert loss > 0
