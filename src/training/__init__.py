"""Two-phase training: losses, engine, curriculum."""

from src.training.engine import EarlyStopping, evaluate_epoch, train_one_epoch
from src.training.losses import build_criterion, label_smoothed_ce_numpy

__all__ = [
    "label_smoothed_ce_numpy",
    "build_criterion",
    "train_one_epoch",
    "evaluate_epoch",
    "EarlyStopping",
]
