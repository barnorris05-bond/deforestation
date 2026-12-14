"""Confidence calibration: ECE and post-hoc temperature scaling (Section 9.2)."""

from __future__ import annotations

import numpy as np

EPS = 1e-12


def softmax(logits: np.ndarray, axis: int = 1) -> np.ndarray:
    z = np.asarray(logits, dtype=np.float64)
    z = z - z.max(axis=axis, keepdims=True)
    exp = np.exp(z)
    return exp / np.clip(exp.sum(axis=axis, keepdims=True), EPS, None)


def negative_log_likelihood(logits: np.ndarray, targets: np.ndarray) -> float:
    logits = np.asarray(logits, dtype=np.float64)
    targets = np.asarray(targets).astype(np.int64).reshape(-1)
    shifted = logits - logits.max(axis=1, keepdims=True)
    log_z = np.log(np.exp(shifted).sum(axis=1))
    log_probs = shifted - log_z[:, None]
    return float(-log_probs[np.arange(targets.shape[0]), targets].mean())


def reliability_diagram_data(
    probs: np.ndarray, targets: np.ndarray, n_bins: int = 15
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return (bin_confidence, bin_accuracy, bin_count) for equal-width bins."""
    probs = np.asarray(probs, dtype=np.float64)
    targets = np.asarray(targets).astype(np.int64).reshape(-1)
    if probs.ndim != 2:
        raise ValueError("probs must be (N, C)")
    if probs.shape[0] != targets.shape[0]:
        raise ValueError("probs and targets must have the same number of rows")
    if n_bins < 1:
        raise ValueError("n_bins must be >= 1")

    conf = probs.max(axis=1)
    pred = probs.argmax(axis=1)
    correct = (pred == targets).astype(np.float64)

    edges = np.linspace(0.0, 1.0, n_bins + 1)
    # Confidence in [0,1] -> bin index; the right edge belongs to the last bin.
    idx = np.clip(np.digitize(conf, edges[1:-1], right=False), 0, n_bins - 1)

    bin_conf = np.zeros(n_bins)
    bin_acc = np.zeros(n_bins)
    bin_count = np.zeros(n_bins, dtype=np.int64)
    for b in range(n_bins):
        mask = idx == b
        count = int(mask.sum())
        bin_count[b] = count
        if count:
            bin_conf[b] = conf[mask].mean()
            bin_acc[b] = correct[mask].mean()
    return bin_conf, bin_acc, bin_count


def expected_calibration_error(
    probs: np.ndarray, targets: np.ndarray, n_bins: int = 15
) -> float:
    """``ECE = sum_m |B_m| / N * |acc(B_m) - conf(B_m)|``."""
    bin_conf, bin_acc, bin_count = reliability_diagram_data(probs, targets, n_bins)
    n = bin_count.sum()
    if n == 0:
        return 0.0
    return float(np.sum(bin_count / n * np.abs(bin_acc - bin_conf)))


def fit_temperature(
    logits: np.ndarray,
    targets: np.ndarray,
    bounds: tuple[float, float] = (0.05, 10.0),
) -> float:
    """Minimize validation NLL over a single scalar ``T > 0`` (Guo et al., 2017)."""
    from scipy.optimize import minimize_scalar

    logits = np.asarray(logits, dtype=np.float64)
    targets = np.asarray(targets).astype(np.int64).reshape(-1)
    if logits.shape[0] != targets.shape[0]:
        raise ValueError("logits and targets must have the same number of rows")

    def objective(t: float) -> float:
        return negative_log_likelihood(logits / t, targets)

    result = minimize_scalar(objective, bounds=bounds, method="bounded")
    return float(result.x)


def apply_temperature(logits: np.ndarray, temperature: float) -> np.ndarray:
    """Calibrated probabilities; argmax is unchanged for ``T > 0``."""
    if temperature <= 0:
        raise ValueError("temperature must be positive")
    return softmax(np.asarray(logits, dtype=np.float64) / temperature)


def calibration_report(
    logits: np.ndarray,
    targets: np.ndarray,
    n_bins: int = 15,
    ece_threshold: float = 0.03,
) -> dict[str, object]:
    """Uncalibrated vs temperature-scaled calibration summary."""
    probs = softmax(logits)
    ece_before = expected_calibration_error(probs, targets, n_bins)
    temperature = fit_temperature(logits, targets)
    probs_cal = apply_temperature(logits, temperature)
    ece_after = expected_calibration_error(probs_cal, targets, n_bins)

    def accuracy(p: np.ndarray) -> float:
        return float((p.argmax(axis=1) == np.asarray(targets)).mean())

    return {
        "temperature": temperature,
        "ece_before": ece_before,
        "ece_after": ece_after,
        "nll_before": negative_log_likelihood(logits, targets),
        "nll_after": negative_log_likelihood(logits / temperature, targets),
        "accuracy_before": accuracy(probs),
        "accuracy_after": accuracy(probs_cal),
        "needs_scaling": ece_before > ece_threshold,
        "n_bins": n_bins,
    }
