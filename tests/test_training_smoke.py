"""TDD gate: the full two-phase curriculum and evaluation pipeline run end to end."""

from __future__ import annotations

import json

import numpy as np
import pytest

torch = pytest.importorskip("torch")

from src.config import load_config  # noqa: E402
from src.data.dataset import build_dataloaders  # noqa: E402
from src.training.engine import EarlyStopping  # noqa: E402
from src.training.train import run_training  # noqa: E402


@pytest.fixture(scope="module")
def tiny_cfg(splits_dir, tmp_path_factory):
    cfg = load_config()
    root = tmp_path_factory.mktemp("pipeline")
    cfg["data"]["splits_dir"] = str(splits_dir)
    cfg["data"]["image_size"] = 96
    cfg["data"]["batch_size"] = 4
    cfg["data"]["num_workers"] = 0
    cfg["project"]["output_root"] = str(root)
    cfg["training"]["checkpoint_dir"] = str(root / "checkpoints")
    cfg["training"]["amp"] = False
    cfg["evaluation"]["figures_dir"] = str(root / "figures")
    cfg["evaluation"]["tables_dir"] = str(root / "tables")
    cfg["evaluation"]["batch_size"] = 4
    return cfg


@pytest.fixture(scope="module")
def tiny_loaders(tiny_cfg):
    return build_dataloaders(
        splits_dir=tiny_cfg["data"]["splits_dir"],
        image_size=96,
        batch_size=4,
        num_workers=0,
        with_test=False,
    )


def test_early_stopping_behaviour():
    stopper = EarlyStopping(patience=2, mode="min")
    assert stopper.step(1.0) is True
    assert stopper.step(1.1) is False
    assert stopper.step(1.2) is False
    assert stopper.should_stop is True

    keeper = EarlyStopping(patience=3, mode="max")
    for value in (0.5, 0.6, 0.55, 0.7):
        keeper.step(value)
    assert keeper.should_stop is False


@pytest.mark.slow
def test_two_phase_training_and_evaluation(tiny_cfg, tiny_loaders):
    from src.evaluation.evaluate import run_evaluation

    result = run_training(
        tiny_cfg, device="cpu", phase1_epochs=1, phase2_epochs=1, pretrained=False,
        dataloaders=tiny_loaders,
    )
    assert result["best_macro_f1"] >= 0.0
    assert len(result["history"]) >= 2
    assert result["history"][0]["phase"] == 1
    assert any(record["phase"] == 2 for record in result["history"])

    checkpoint = result["checkpoint"]
    from pathlib import Path

    assert Path(checkpoint).exists()
    history_path = Path(checkpoint).parent / "training_history.json"
    history = json.loads(history_path.read_text())
    assert len(history) == len(result["history"])
    assert "val_macro_f1" in history[0]

    report = run_evaluation(tiny_cfg, checkpoint=checkpoint, split="test", device="cpu")
    assert 0.0 <= report["metrics"]["overall_accuracy"] <= 1.0
    assert 0.0 <= report["calibration"]["ece_before"] <= 1.0
    assert report["calibration"]["temperature"] > 0
    assert len(report["metrics"]["per_class"]) == 10
    assert (Path(tiny_cfg["evaluation"]["tables_dir"]) / "evaluation_test.json").exists()
    assert np.array(report["normalized_confusion_matrix"]).shape == (10, 10)


def test_phase1_only_trains_head(tiny_cfg, tiny_loaders):
    """Phase 1 must not change convolutional trunk weights."""
    from src.models.resnet50 import EuroSATResNet50
    from src.training.engine import make_scaler, train_one_epoch
    from src.training.losses import build_criterion
    from src.training.train import build_optimizers

    model = EuroSATResNet50(pretrained=False)
    model.freeze_backbone()
    optimizer_p1, _, _ = build_optimizers(model, tiny_cfg)
    assert all(p.requires_grad for p in optimizer_p1.param_groups[0]["params"])

    before = {name: p.detach().clone() for name, p in model.backbone.named_parameters()
              if not name.startswith("fc.")}
    loader = tiny_loaders["train"]
    train_one_epoch(
        model, loader, build_criterion(0.1), optimizer_p1, make_scaler(False),
        torch.device("cpu"), amp=False, frozen_backbone=True,
    )
    for name, param in model.backbone.named_parameters():
        if name.startswith("fc."):
            continue
        assert torch.equal(param.detach(), before[name]), f"frozen parameter changed: {name}"
