"""Grad-CAM spatial attribution on ``layer4[-1].conv3`` (Section 9.3)."""

from __future__ import annotations

from typing import Any, cast

import numpy as np
import torch
import torch.nn.functional as F


class GradCAM:
    """Gradient-weighted Class Activation Mapping for the ResNet50 trunk."""

    def __init__(self, model: torch.nn.Module, target_layer: torch.nn.Module | None = None) -> None:
        self.model = model
        self.model.eval()
        self.activations: torch.Tensor | None = None
        self.gradients: torch.Tensor | None = None
        backbone: Any = cast(Any, model).backbone
        layer = target_layer if target_layer is not None else backbone.layer4[-1].conv3
        self.fwd_hook = layer.register_forward_hook(self._save_activation)
        self.bwd_hook = layer.register_full_backward_hook(self._save_gradient)

    def _save_activation(self, module, inputs, output) -> None:
        self.activations = output.detach()

    def _save_gradient(self, module, grad_input, grad_output) -> None:
        self.gradients = grad_output[0].detach()

    def generate_heatmap(self, input_tensor: torch.Tensor, target_class: int | None = None) -> torch.Tensor:
        """Return a normalized (H, W) heatmap; ``target_class=None`` uses the argmax."""
        if input_tensor.dim() == 3:
            input_tensor = input_tensor.unsqueeze(0)
        was_training = self.model.training
        self.model.eval()

        self.model.zero_grad(set_to_none=True)
        logits = self.model(input_tensor)
        cls = int(torch.argmax(logits, dim=1).item()) if target_class is None else int(target_class)
        # Gradient of the raw class score (not softmax) so magnitude is not saturated.
        logits[0, cls].backward()

        if self.gradients is None or self.activations is None:
            raise RuntimeError("Grad-CAM hooks did not capture activations; check the target layer")

        weights = self.gradients.mean(dim=(2, 3), keepdim=True)
        cam = torch.relu((weights * self.activations).sum(dim=1, keepdim=True))
        cam = F.interpolate(
            cam,
            size=(input_tensor.shape[2], input_tensor.shape[3]),
            mode="bilinear",
            align_corners=False,
        ).squeeze()
        cam = cam.detach().cpu().float()
        lo, hi = float(cam.min()), float(cam.max())
        cam = (cam - lo) / (hi - lo) if hi - lo > 1e-8 else torch.zeros_like(cam)
        if was_training:
            self.model.train()
        return cam

    def remove_hooks(self) -> None:
        self.fwd_hook.remove()
        self.bwd_hook.remove()

    def __enter__(self) -> GradCAM:
        return self

    def __exit__(self, *exc) -> None:
        self.remove_hooks()


def overlay_heatmap(rgb: np.ndarray, heatmap: np.ndarray, alpha: float = 0.45) -> np.ndarray:
    """Blend a jet-coloured heatmap over an (H, W, 3) RGB image in float [0, 1]."""
    from matplotlib import colormaps

    if rgb.shape[:2] != heatmap.shape[:2]:
        raise ValueError(f"Shape mismatch: rgb {rgb.shape[:2]} vs heatmap {heatmap.shape[:2]}")
    rgb = np.clip(rgb, 0.0, 1.0)
    colored = colormaps["jet"](np.clip(heatmap, 0.0, 1.0))[..., :3]
    return np.clip((1 - alpha) * rgb + alpha * colored, 0.0, 1.0)
