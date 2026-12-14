"""TDD gate: classification metrics against scikit-learn and closed-form checks."""

from __future__ import annotations

import numpy as np
import pytest

from src.evaluation.metrics import (
    classification_metrics,
    cohen_kappa,
    confusion_matrix,
    macro_f1,
    normalized_confusion_matrix,
    overall_accuracy,
    per_class_report,
    roc_auc_score_safe,
)


@pytest.fixture(scope="module")
def sample():
    rng = np.random.default_rng(0)
    y_true = rng.integers(0, 10, size=200)
    # 70% correct predictions, the rest random
    correct = rng.random(200) < 0.7
    y_pred = np.where(correct, y_true, rng.integers(0, 10, size=200))
    return y_true, y_pred


def test_confusion_matrix_totals(sample):
    y_true, y_pred = sample
    cm = confusion_matrix(y_true, y_pred)
    assert cm.shape == (10, 10)
    assert cm.sum() == 200
    assert overall_accuracy(cm) == pytest.approx((y_true == y_pred).mean())


def test_confusion_matrix_matches_sklearn(sample):
    sklearn_metrics = pytest.importorskip("sklearn.metrics")
    y_true, y_pred = sample
    cm = confusion_matrix(y_true, y_pred)
    assert np.array_equal(cm, sklearn_metrics.confusion_matrix(y_true, y_pred, labels=list(range(10))))


def test_kappa_matches_sklearn(sample):
    sklearn_metrics = pytest.importorskip("sklearn.metrics")
    y_true, y_pred = sample
    cm = confusion_matrix(y_true, y_pred)
    assert cohen_kappa(cm) == pytest.approx(
        sklearn_metrics.cohen_kappa_score(y_true, y_pred), abs=1e-9
    )


def test_macro_f1_matches_sklearn(sample):
    sklearn_metrics = pytest.importorskip("sklearn.metrics")
    y_true, y_pred = sample
    expected = sklearn_metrics.f1_score(y_true, y_pred, average="macro", zero_division=0)
    assert macro_f1(confusion_matrix(y_true, y_pred)) == pytest.approx(expected, abs=1e-9)


def test_per_class_metrics_are_consistent():
    y_true = [0, 0, 1, 1, 2]
    y_pred = [0, 1, 1, 1, 2]
    rows = per_class_report(confusion_matrix(y_true, y_pred, num_classes=3), ["a", "b", "c"])
    class_a = rows[0]
    assert class_a["precision"] == pytest.approx(1.0)
    assert class_a["recall"] == pytest.approx(0.5)
    assert class_a["f1"] == pytest.approx(2 / 3)
    assert class_a["support"] == 2
    class_c = rows[2]
    assert class_c["precision"] == pytest.approx(1.0)
    assert class_c["iou"] == pytest.approx(1.0)


def test_perfect_predictions():
    y = list(range(10)) * 3
    metrics = classification_metrics(y, y)
    assert metrics["overall_accuracy"] == 1.0
    assert metrics["macro_f1"] == 1.0
    assert metrics["kappa"] == 1.0


def test_normalized_confusion_rows_sum_to_one(sample):
    y_true, y_pred = sample
    norm = normalized_confusion_matrix(confusion_matrix(y_true, y_pred))
    assert np.allclose(norm.sum(axis=1), 1.0)


def test_invalid_label_range_rejected():
    with pytest.raises(ValueError):
        confusion_matrix([0, 11], [0, 1])
    with pytest.raises(ValueError):
        confusion_matrix([0, 1], [0, -1])


def test_auc_guard_for_single_class():
    assert roc_auc_score_safe([1, 1, 1], [0.1, 0.2, 0.3]) == 0.5
    assert roc_auc_score_safe([0, 1, 0, 1], [0.1, 0.9, 0.2, 0.8]) == pytest.approx(1.0)
