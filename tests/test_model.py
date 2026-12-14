"""TDD gate: ResNet50 forward contract, phase controls and LR grouping."""

from __future__ import annotations

import pytest

torch = pytest.importorskip("torch")
import torch.nn as nn  # noqa: E402

from src.models.gradcam import GradCAM, overlay_heatmap  # noqa: E402
from src.models.resnet50 import EuroSATResNet50, build_model  # noqa: E402


@pytest.fixture(scope="module")
def model():
    return EuroSATResNet50(num_classes=10, pretrained=False)


def test_forward_shape(model):
    logits = model(torch.randn(2, 3, 224, 224))
    assert logits.shape == (2, 10)


def test_head_architecture(model):
    head = model.backbone.fc
    assert isinstance(head, nn.Sequential)
    assert head[0].out_features == 512
    assert head[0].bias is None
    assert isinstance(head[1], nn.BatchNorm1d)
    assert head[-1].out_features == 10


def test_feature_extractor_shape(model):
    features = model.features(torch.randn(2, 3, 224, 224))
    assert features.shape == (2, 2048)


def test_parameter_count_matches_resnet50_budget(model):
    counts = model.count_parameters()
    assert 23.0e6 < counts["total"] < 25.0e6


def test_freeze_backbone_only_head_trainable(model):
    model.freeze_backbone()
    trainable = {name for name, p in model.backbone.named_parameters() if p.requires_grad}
    assert trainable, "head must stay trainable"
    assert all(name.startswith("fc.") for name in trainable)
    count = model.count_parameters()
    assert count["trainable"] < count["total"]
    model.unfreeze_all()
    assert model.count_parameters()["trainable"] == model.count_parameters()["total"]


def test_frozen_batch_norm_stays_in_eval(model):
    model.freeze_backbone()
    model.train()
    model.set_backbone_bn_eval()
    assert model.backbone.bn1.training is False
    assert model.backbone.layer4[0].bn1.training is False
    assert model.backbone.fc[1].training is True, "head BatchNorm must keep training"


def test_differential_param_groups(model):
    model.unfreeze_all()
    groups = model.get_differential_param_groups(lr_early=1e-5, lr_late=1e-4, lr_head=3e-4)
    assert len(groups) == 6
    lrs = {group["lr"] for group in groups}
    assert lrs == {1e-5, 1e-4, 3e-4}

    seen = []
    for group in groups:
        for param in group["params"]:
            seen.append(id(param))
    all_trainable = {id(p) for p in model.parameters() if p.requires_grad}
    assert len(seen) == len(set(seen)), "each parameter must appear exactly once"
    assert set(seen) == all_trainable

    head_groups = [g for g in groups if g["lr"] == 3e-4]
    assert head_groups, "head learning rate group must exist"


def test_weight_decay_excludes_bias_and_norm(model):
    model.unfreeze_all()
    groups = model.get_differential_param_groups()
    decayed = {id(p) for g in groups if g["weight_decay"] > 0 for p in g["params"]}
    no_decay = {id(p) for g in groups if g["weight_decay"] == 0.0 for p in g["params"]}
    assert not decayed & no_decay
    for name, param in model.backbone.named_parameters():
        if name.endswith(".bias") or name.startswith("bn1"):
            assert id(param) in no_decay, name


def test_gradcam_heatmap_shape_and_range(model):
    model.eval()
    cam = GradCAM(model)
    try:
        heatmap = cam.generate_heatmap(torch.randn(1, 3, 224, 224), target_class=1)
    finally:
        cam.remove_hooks()
    assert heatmap.shape == (224, 224)
    assert float(heatmap.min()) >= 0.0 and float(heatmap.max()) <= 1.0


def test_gradcam_uses_argmax_when_target_is_none(model):
    cam = GradCAM(model)
    try:
        heatmap = cam.generate_heatmap(torch.randn(3, 224, 224))
    finally:
        cam.remove_hooks()
    assert heatmap.shape == (224, 224)


def test_overlay_heatmap_shape(model):
    rgb = torch.rand(3, 224, 224).numpy().transpose(1, 2, 0)
    heatmap = torch.rand(224, 224).numpy()
    overlay = overlay_heatmap(rgb, heatmap, alpha=0.5)
    assert overlay.shape == (224, 224, 3)
    assert overlay.min() >= 0.0 and overlay.max() <= 1.0


def test_overlay_rejects_shape_mismatch():
    with pytest.raises(ValueError):
        overlay_heatmap(torch.rand(3, 32, 32).numpy().transpose(1, 2, 0), torch.rand(16, 16).numpy())


def test_build_model_device_override():
    built = build_model(num_classes=10, pretrained=False, device="cpu")
    assert next(built.parameters()).device.type == "cpu"
