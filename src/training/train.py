"""Two-phase transfer-learning curriculum (Sections 7-8).

Phase 1 freezes the trunk and warms the head for a few epochs. Phase 2 unfreezes
everything with three learning-rate groups, cosine annealing, AMP, gradient
clipping, macro-F1 checkpointing and early stopping on validation loss.
"""

from __future__ import annotations

import json
from pathlib import Path

import torch

from src.config import Config, load_config
from src.data.dataset import build_dataloaders
from src.models.resnet50 import EuroSATResNet50
from src.training.engine import (
    EarlyStopping,
    EpochTimer,
    collect_memory,
    evaluate_epoch,
    make_scaler,
    resolve_device,
    train_one_epoch,
)
from src.training.losses import build_criterion
from src.utils.logging import get_logger
from src.utils.seed import seed_everything

log = get_logger("train")


def build_optimizers(model: EuroSATResNet50, cfg: Config):
    """Return (phase1_optimizer, phase2_optimizer, phase2_scheduler)."""
    p1 = cfg.training.phase1
    p2 = cfg.training.phase2
    optimizer_p1 = torch.optim.AdamW(
        model.trainable_parameters(), lr=p1.lr_head, weight_decay=p1.weight_decay
    )
    optimizer_p2 = torch.optim.AdamW(
        model.get_differential_param_groups(
            lr_early=p2.lr_early,
            lr_late=p2.lr_late,
            lr_head=p2.lr_head,
            weight_decay=p2.weight_decay,
        )
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer_p2, T_max=max(int(p2.epochs), 1), eta_min=p2.eta_min
    )
    return optimizer_p1, optimizer_p2, scheduler


def run_training(
    cfg: Config | None = None,
    device: str | None = None,
    phase1_epochs: int | None = None,
    phase2_epochs: int | None = None,
    pretrained: bool | None = None,
    checkpoint_dir: str | Path | None = None,
    dataloaders: dict | None = None,
) -> dict[str, object]:
    """Execute the full curriculum and return the training history."""
    cfg = cfg or load_config()
    seed_everything(cfg.project.seed)
    torch_device = resolve_device(device)
    log.info("Training on device: %s", torch_device)

    loaders = dataloaders or build_dataloaders(
        splits_dir=cfg.resolve("data.splits_dir"),
        image_size=cfg.data.image_size,
        batch_size=cfg.data.batch_size,
        num_workers=cfg.data.num_workers,
        seed=cfg.project.seed,
        augmentation=dict(cfg.data.augmentation),
        with_test=False,
    )
    if "train" not in loaders or "val" not in loaders:
        raise FileNotFoundError("train/val manifests are required; run scripts/prepare_data.py first")

    ckpt_dir = Path(checkpoint_dir) if checkpoint_dir else cfg.resolve("training.checkpoint_dir")
    ckpt_dir.mkdir(parents=True, exist_ok=True)
    best_path = ckpt_dir / "best_resnet50_eurosat.pt"

    use_pretrained = cfg.model.pretrained if pretrained is None else pretrained
    model = EuroSATResNet50(
        num_classes=cfg.model.num_classes,
        dropout_rate=cfg.model.dropout,
        pretrained=use_pretrained,
    ).to(torch_device)

    criterion = build_criterion(float(cfg.training.loss.label_smoothing))
    amp = bool(cfg.training.amp)
    scaler = make_scaler(amp)
    grad_clip = float(cfg.training.grad_clip_norm)
    n1 = int(phase1_epochs if phase1_epochs is not None else cfg.training.phase1.epochs)
    n2 = int(phase2_epochs if phase2_epochs is not None else cfg.training.phase2.epochs)

    optimizer_p1, optimizer_p2, scheduler_p2 = build_optimizers(model, cfg)
    history: list[dict] = []
    best_macro_f1 = -1.0

    # ---------------- Phase 1: frozen trunk, head warm-up ----------------
    log.info("Phase 1: head warm-up, %d epochs", n1)
    model.freeze_backbone()
    for epoch in range(1, n1 + 1):
        with EpochTimer() as timer:
            train_metrics = train_one_epoch(
                model, loaders["train"], criterion, optimizer_p1, scaler, torch_device,
                amp=amp, grad_clip_norm=grad_clip, frozen_backbone=True,
            )
            val_metrics = evaluate_epoch(model, loaders["val"], criterion, torch_device, amp=amp)
            collect_memory()
        record = {
            "phase": 1,
            "epoch": epoch,
            "lr_head": optimizer_p1.param_groups[0]["lr"],
            "seconds": round(timer.elapsed, 2),
            **{f"train_{k}": v for k, v in train_metrics.items()},
            **{f"val_{k}": v for k, v in val_metrics.items()},
        }
        history.append(record)
        log.info(
            "P1 %02d/%02d %.1fs train_loss=%.4f train_acc=%.4f val_loss=%.4f val_acc=%.4f macro_f1=%.4f",
            epoch, n1, timer.elapsed, train_metrics["loss"], train_metrics["accuracy"],
            val_metrics["loss"], val_metrics["accuracy"], val_metrics["macro_f1"],
        )

    # ---------------- Phase 2: differential fine-tuning ----------------
    log.info("Phase 2: differential fine-tuning, %d epochs", n2)
    model.unfreeze_all()
    stopper = EarlyStopping(patience=int(cfg.training.phase2.early_stop_patience), mode="min")

    for epoch in range(1, n2 + 1):
        with EpochTimer() as timer:
            train_metrics = train_one_epoch(
                model, loaders["train"], criterion, optimizer_p2, scaler, torch_device,
                amp=amp, grad_clip_norm=grad_clip, frozen_backbone=False,
            )
            val_metrics = evaluate_epoch(model, loaders["val"], criterion, torch_device, amp=amp)
            collect_memory()
        scheduler_p2.step()
        global_epoch = n1 + epoch

        record = {
            "phase": 2,
            "epoch": global_epoch,
            "lr_groups": [group["lr"] for group in optimizer_p2.param_groups],
            "seconds": round(timer.elapsed, 2),
            **{f"train_{k}": v for k, v in train_metrics.items()},
            **{f"val_{k}": v for k, v in val_metrics.items()},
        }
        history.append(record)
        log.info(
            "P2 %02d/%02d %.1fs train_loss=%.4f train_acc=%.4f val_loss=%.4f val_acc=%.4f macro_f1=%.4f",
            global_epoch, n1 + n2, timer.elapsed, train_metrics["loss"], train_metrics["accuracy"],
            val_metrics["loss"], val_metrics["accuracy"], val_metrics["macro_f1"],
        )

        if val_metrics["macro_f1"] > best_macro_f1:
            best_macro_f1 = float(val_metrics["macro_f1"])
            torch.save(
                {
                    "epoch": global_epoch,
                    "model_state_dict": model.state_dict(),
                    "best_macro_f1": best_macro_f1,
                    "val_metrics": {k: v for k, v in val_metrics.items()},
                    "config": dict(cfg),
                },
                best_path,
            )
            log.info("  saved checkpoint (macro-F1 %.4f)", best_macro_f1)

        if stopper.step(float(val_metrics["loss"])):
            log.info("  validation loss improved")
        elif stopper.should_stop:
            log.info("  early stopping after %d epochs without improvement", stopper.patience)
            break

    history_path = ckpt_dir / "training_history.json"
    history_path.write_text(json.dumps(history, indent=2), encoding="utf-8")
    log.info("History written to %s", history_path)
    log.info("Best validation macro-F1: %.4f", best_macro_f1)

    return {
        "best_macro_f1": best_macro_f1,
        "checkpoint": str(best_path),
        "history": history,
        "device": torch_device.type,
        "parameters": model.count_parameters(),
    }
