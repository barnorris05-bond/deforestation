"""Epoch loops with AMP, gradient clipping, macro-F1 model selection."""

from __future__ import annotations

import contextlib
import gc
import os
import time
from typing import Any

import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import accuracy_score, cohen_kappa_score, f1_score

from src.utils.logging import get_logger

log = get_logger("engine")

CPU_THREADS = 8


def xpu_available() -> bool:
    """True only when this PyTorch build has a working Intel XPU backend."""
    xpu = getattr(torch, "xpu", None)
    if xpu is None:
        return False
    try:
        return bool(xpu.is_available() and xpu.device_count() > 0)
    except Exception:  # a CPU-only wheel raises on some versions
        return False


def _amp_context(device: torch.device, enabled: bool):
    if enabled and device.type == "cuda":
        return torch.amp.autocast(device_type="cuda", dtype=torch.float16)
    if enabled and device.type == "xpu":
        # Arc iGPU: bfloat16 autocast needs no gradient scaler.
        return torch.amp.autocast(device_type="xpu", dtype=torch.bfloat16)
    return torch.autocast(device_type="cpu", enabled=False)


def train_one_epoch(
    model: nn.Module,
    loader,
    criterion: nn.Module,
    optimizer: torch.optim.Optimizer,
    scaler: torch.amp.GradScaler,
    device: torch.device,
    amp: bool = True,
    grad_clip_norm: float = 1.0,
    frozen_backbone: bool = False,
) -> dict[str, float]:
    """One supervised epoch; returns mean loss and accuracy."""
    model.train()
    freeze_bn = getattr(model, "set_backbone_bn_eval", None)
    if frozen_backbone and callable(freeze_bn):
        freeze_bn()

    running_loss = 0.0
    preds_all, targets_all = [], []

    for images, targets in loader:
        images = images.to(device, non_blocking=True)
        targets = targets.to(device, non_blocking=True)
        optimizer.zero_grad(set_to_none=True)

        with _amp_context(device, amp):
            logits = model(images)
            loss = criterion(logits, targets)

        if scaler.is_enabled():
            scaler.scale(loss).backward()
            if grad_clip_norm > 0:
                scaler.unscale_(optimizer)
                torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=grad_clip_norm)
            scaler.step(optimizer)
            scaler.update()
        else:
            loss.backward()
            if grad_clip_norm > 0:
                torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=grad_clip_norm)
            optimizer.step()

        running_loss += float(loss.item()) * images.size(0)
        preds_all.append(torch.argmax(logits, dim=1).detach().cpu().numpy())
        targets_all.append(targets.detach().cpu().numpy())

    y_true = np.concatenate(targets_all)
    y_pred = np.concatenate(preds_all)
    return {
        "loss": running_loss / max(len(loader.dataset), 1),
        "accuracy": float(accuracy_score(y_true, y_pred)),
    }


@torch.no_grad()
def evaluate_epoch(
    model: nn.Module,
    loader,
    criterion: nn.Module,
    device: torch.device,
    amp: bool = True,
    collect_logits: bool = False,
) -> dict[str, Any]:
    """Validation/test pass returning loss, accuracy, macro-F1 and kappa."""
    model.eval()
    running_loss = 0.0
    preds_all, targets_all, logits_all = [], [], []

    for images, targets in loader:
        images = images.to(device, non_blocking=True)
        targets = targets.to(device, non_blocking=True)
        with _amp_context(device, amp):
            logits = model(images)
            loss = criterion(logits, targets)
        running_loss += float(loss.item()) * images.size(0)
        logits_all.append(logits.detach().float().cpu().numpy())
        preds_all.append(torch.argmax(logits, dim=1).cpu().numpy())
        targets_all.append(targets.cpu().numpy())

    y_true = np.concatenate(targets_all)
    y_pred = np.concatenate(preds_all)
    metrics: dict[str, object] = {
        "loss": running_loss / max(len(loader.dataset), 1),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "macro_f1": float(f1_score(y_true, y_pred, average="macro", zero_division=0)),
        "kappa": float(cohen_kappa_score(y_true, y_pred)),
        "n_samples": int(y_true.shape[0]),
    }
    if collect_logits:
        metrics["logits"] = np.concatenate(logits_all)
        metrics["targets"] = y_true
    return metrics


class EarlyStopping:
    """Stop when the monitored metric fails to improve for ``patience`` epochs."""

    def __init__(self, patience: int = 7, min_delta: float = 0.0, mode: str = "max") -> None:
        if mode not in {"max", "min"}:
            raise ValueError("mode must be 'max' or 'min'")
        self.patience = patience
        self.min_delta = min_delta
        self.mode = mode
        self.best = -np.inf if mode == "max" else np.inf
        self.bad_epochs = 0
        self.should_stop = False

    def step(self, value: float) -> bool:
        """Return True when the metric improved."""
        improved = value > self.best + self.min_delta if self.mode == "max" else value < self.best - self.min_delta
        if improved:
            self.best = value
            self.bad_epochs = 0
        else:
            self.bad_epochs += 1
            if self.bad_epochs >= self.patience:
                self.should_stop = True
        return improved


class EpochTimer:
    """Context manager that reports wall-clock seconds."""

    def __enter__(self) -> EpochTimer:
        self.start = time.perf_counter()
        return self

    def __exit__(self, *exc) -> None:
        self.elapsed = time.perf_counter() - self.start


def make_scaler(enabled: bool) -> torch.amp.GradScaler:
    """GradScaler is only meaningful for fp16 on CUDA."""
    return torch.amp.GradScaler("cuda", enabled=enabled and torch.cuda.is_available())


def resolve_device(requested: str | None = None, cpu_threads: int = CPU_THREADS) -> torch.device:
    """Pick Intel XPU first, then CUDA, then a tuned CPU.

    A missing backend is never fatal: a request for an absent XPU/CUDA device
    falls back to CPU with a warning instead of raising.
    """
    if requested:
        device = torch.device(requested)
        if device.type == "xpu" and not xpu_available():
            log.warning("XPU requested but not available in this torch build; using CPU")
            device = torch.device("cpu")
        elif device.type == "cuda" and not torch.cuda.is_available():
            log.warning("CUDA requested but not available; using CPU")
            device = torch.device("cpu")
    elif xpu_available():
        device = torch.device("xpu")
    elif torch.cuda.is_available():
        device = torch.device("cuda")
    else:
        device = torch.device("cpu")

    if device.type == "cpu":
        threads = max(1, min(int(cpu_threads), os.cpu_count() or int(cpu_threads)))
        torch.set_num_threads(threads)
        log.info("CPU execution: torch.set_num_threads(%d)", threads)
    else:
        log.info("Accelerator execution: %s (%s)", device.type, device)
    return device


def collect_memory() -> None:
    """Release Python garbage and accelerator caches between epochs or tiles."""
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    if xpu_available():
        with contextlib.suppress(Exception):
            torch.xpu.empty_cache()
