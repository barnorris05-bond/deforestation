"""Deterministic seed protocol (Section 4.1 of the methodology).

Bit-for-bit reproducibility needs more than ``torch.manual_seed``: cuDNN
algorithms, the CUBLAS workspace and the Python hash seed all inject
non-determinism, so they are pinned here as well.
"""

from __future__ import annotations

import os
import random
from typing import Any

import numpy as np


def seed_everything(seed: int = 42) -> None:
    """Pin Python, NumPy and (when installed) PyTorch CPU/CUDA randomness."""
    random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)
    np.random.seed(seed)

    try:
        import torch
    except ImportError:  # core math functions must work without torch
        return

    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed(seed)
        torch.cuda.manual_seed_all(seed)
    xpu = getattr(torch, "xpu", None)
    try:
        if xpu is not None and xpu.is_available():
            xpu.manual_seed_all(seed)
    except Exception:  # an XPU build is optional; never fail the protocol
        pass
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False
    os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")
    torch.use_deterministic_algorithms(True, warn_only=True)


def seeded_rng(seed: int = 42) -> np.random.Generator:
    """A local NumPy generator, so library code never touches global state."""
    return np.random.default_rng(seed)


def get_generator(seed: int = 42) -> Any:
    """Return a ``torch.Generator`` seeded for DataLoader shuffling, or None."""
    try:
        import torch
    except ImportError:
        return None
    generator = torch.Generator()
    generator.manual_seed(seed)
    return generator
