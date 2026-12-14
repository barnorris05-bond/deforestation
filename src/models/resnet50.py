"""ResNet50 with a regularized scene-classification head (Section 6).

The head is ``2048 -> 512 (BN, GELU, Dropout) -> 10``. Phase 1 freezes the
convolutional trunk with BatchNorm held in eval mode; Phase 2 unfreezes all
weights and trains three depth-aware parameter groups.
"""

from __future__ import annotations

import torch
import torch.nn as nn
from torchvision import models
from torchvision.models import ResNet50_Weights

EARLY_PREFIXES = ("conv1", "bn1", "layer1", "layer2")
LATE_PREFIXES = ("layer3", "layer4")


class EuroSATResNet50(nn.Module):
    """ImageNet-pretrained ResNet50 with a domain-adapted classifier."""

    def __init__(self, num_classes: int = 10, dropout_rate: float = 0.4, pretrained: bool = True) -> None:
        super().__init__()
        weights = ResNet50_Weights.IMAGENET1K_V2 if pretrained else None
        self.backbone = models.resnet50(weights=weights)
        in_features = self.backbone.fc.in_features
        self.backbone.fc = nn.Sequential(
            nn.Linear(in_features, 512, bias=False),
            nn.BatchNorm1d(512),
            nn.GELU(),
            nn.Dropout(p=dropout_rate),
            nn.Linear(512, num_classes),
        )
        self.num_classes = num_classes

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.backbone(x)

    def features(self, x: torch.Tensor) -> torch.Tensor:
        """Return the pre-head 2048-D pooled feature vector."""
        b = self.backbone
        x = b.conv1(x)
        x = b.bn1(x)
        x = b.relu(x)
        x = b.maxpool(x)
        x = b.layer1(x)
        x = b.layer2(x)
        x = b.layer3(x)
        x = b.layer4(x)
        x = b.avgpool(x)
        return torch.flatten(x, 1)

    def freeze_backbone(self) -> None:
        """Phase 1: only the custom head is trainable."""
        for name, param in self.backbone.named_parameters():
            param.requires_grad = name.startswith("fc.")

    def unfreeze_all(self) -> None:
        """Phase 2: every parameter becomes trainable."""
        for param in self.backbone.parameters():
            param.requires_grad = True

    def set_backbone_bn_eval(self) -> None:
        """Keep frozen BatchNorm statistics untouched during Phase 1."""
        for name, module in self.backbone.named_modules():
            if not name.startswith("fc") and isinstance(module, (nn.BatchNorm2d, nn.BatchNorm1d)):
                module.eval()

    def trainable_parameters(self) -> list[nn.Parameter]:
        return [p for p in self.parameters() if p.requires_grad]

    def count_parameters(self) -> dict[str, int]:
        total = sum(p.numel() for p in self.parameters())
        trainable = sum(p.numel() for p in self.parameters() if p.requires_grad)
        return {"total": total, "trainable": trainable}

    def get_differential_param_groups(
        self,
        lr_early: float = 1e-5,
        lr_late: float = 1e-4,
        lr_head: float = 3e-4,
        weight_decay: float = 1e-2,
    ) -> list[dict[str, object]]:
        """Three learning-rate groups; BatchNorm and bias weights get zero decay."""
        buckets: dict[str, list[nn.Parameter]] = {
            key: [] for key in ("early_decay", "early_no_decay", "late_decay", "late_no_decay",
                                "head_decay", "head_no_decay")
        }
        for name, param in self.backbone.named_parameters():
            if not param.requires_grad:
                continue
            no_decay = param.ndim <= 1 or name.endswith(".bias")
            if name.startswith(EARLY_PREFIXES):
                buckets["early_no_decay" if no_decay else "early_decay"].append(param)
            elif name.startswith(LATE_PREFIXES):
                buckets["late_no_decay" if no_decay else "late_decay"].append(param)
            else:
                buckets["head_no_decay" if no_decay else "head_decay"].append(param)

        return [
            {"params": buckets["early_decay"], "lr": lr_early, "weight_decay": weight_decay},
            {"params": buckets["early_no_decay"], "lr": lr_early, "weight_decay": 0.0},
            {"params": buckets["late_decay"], "lr": lr_late, "weight_decay": weight_decay},
            {"params": buckets["late_no_decay"], "lr": lr_late, "weight_decay": 0.0},
            {"params": buckets["head_decay"], "lr": lr_head, "weight_decay": weight_decay},
            {"params": buckets["head_no_decay"], "lr": lr_head, "weight_decay": 0.0},
        ]


def build_model(
    num_classes: int = 10,
    dropout_rate: float = 0.4,
    pretrained: bool = True,
    device: str | torch.device = "cpu",
) -> EuroSATResNet50:
    model = EuroSATResNet50(num_classes=num_classes, dropout_rate=dropout_rate, pretrained=pretrained)
    return model.to(device)


def load_checkpoint(path: str, device: str | torch.device = "cpu", pretrained: bool = False) -> EuroSATResNet50:
    """Rebuild the architecture and restore a saved state dict."""
    checkpoint = torch.load(path, map_location=device, weights_only=False)
    state = checkpoint.get("model_state_dict", checkpoint)
    num_classes = state["backbone.fc.4.weight"].shape[0] if "backbone.fc.4.weight" in state else 10
    model = EuroSATResNet50(num_classes=num_classes, pretrained=pretrained)
    model.load_state_dict(state)
    return model.to(device)
