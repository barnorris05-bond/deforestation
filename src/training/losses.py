"""Label-smoothed cross-entropy (Section 7.2).

The NumPy reference exists so the smoothing formula itself is unit-tested and can
be compared against ``torch.nn.CrossEntropyLoss(label_smoothing=...)``.
"""

from __future__ import annotations

import numpy as np


def softmax_numpy(logits: np.ndarray) -> np.ndarray:
    z = np.asarray(logits, dtype=np.float64)
    z = z - z.max(axis=1, keepdims=True)
    exp = np.exp(z)
    return exp / exp.sum(axis=1, keepdims=True)


def label_smoothed_ce_numpy(logits: np.ndarray, targets: np.ndarray, smoothing: float = 0.1) -> float:
    """Mean LS-CE: ``-1/B sum_i sum_c q_i(c) log softmax(logits_i)_c``."""
    logits = np.asarray(logits, dtype=np.float64)
    targets = np.asarray(targets).astype(np.int64).reshape(-1)
    if logits.ndim != 2:
        raise ValueError("logits must be (B, C)")
    if logits.shape[0] != targets.shape[0]:
        raise ValueError("Batch size mismatch between logits and targets")
    if not 0.0 <= smoothing < 1.0:
        raise ValueError("smoothing must be in [0, 1)")

    num_classes = logits.shape[1]
    log_probs = np.log(np.clip(softmax_numpy(logits), 1e-12, None))
    q = np.full_like(log_probs, smoothing / num_classes)
    q[np.arange(targets.shape[0]), targets] += 1.0 - smoothing
    return float(-(q * log_probs).sum(axis=1).mean())


def build_criterion(label_smoothing: float = 0.1):
    """Torch criterion matching :func:`label_smoothed_ce_numpy`."""
    import torch.nn as nn

    return nn.CrossEntropyLoss(label_smoothing=label_smoothing)


def smoothed_targets(num_classes: int, target: int, smoothing: float = 0.1) -> np.ndarray:
    """``q(c) = (1 - eps) 1[c = y] + eps / C``."""
    q = np.full(num_classes, smoothing / num_classes, dtype=np.float64)
    q[target] += 1.0 - smoothing
    return q
