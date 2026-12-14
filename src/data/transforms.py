"""Physically valid Sentinel-2 augmentations.

Nadir satellite imagery is invariant under the dihedral group D4, so rotations by
90/180/270 degrees and the four reflections are exact symmetries (no interpolation
artefacts). Photometric jitter stays narrow so a green ``Forest`` patch cannot drift
into brown ``AnnualCrop`` or blue ``River`` (Section 5.3).
"""

from __future__ import annotations

import numpy as np

IMAGENET_MEAN: tuple[float, float, float] = (0.485, 0.456, 0.406)
IMAGENET_STD: tuple[float, float, float] = (0.229, 0.224, 0.225)

# The eight elements of D4, applied to an (H, W, C) array.
D4_OPS: tuple[str, ...] = (
    "identity",
    "rot90",
    "rot180",
    "rot270",
    "flip_h",
    "flip_v",
    "transpose",
    "anti_transpose",
)


def apply_dihedral(image: np.ndarray, op: int | str) -> np.ndarray:
    """Apply one D4 element to an (H, W, C) array without interpolation."""
    name = D4_OPS[op] if isinstance(op, int) else op
    if name not in D4_OPS:
        raise ValueError(f"Unknown D4 operation: {op}")
    if name == "identity":
        return image.copy()
    if name == "rot90":
        return np.rot90(image, 1).copy()
    if name == "rot180":
        return np.rot90(image, 2).copy()
    if name == "rot270":
        return np.rot90(image, 3).copy()
    if name == "flip_h":
        return np.flip(image, axis=1).copy()
    if name == "flip_v":
        return np.flip(image, axis=0).copy()
    if name == "transpose":
        return np.swapaxes(image, 0, 1).copy()
    return np.swapaxes(np.rot90(image, 2), 0, 1).copy()


def dihedral_group_closure() -> np.ndarray:
    """8x8 Cayley table of D4 over the 8 ops (indices), used to prove closure."""
    table = np.zeros((8, 8), dtype=np.int64)
    probe = np.arange(4, dtype=np.uint8).reshape(2, 2, 1)
    for i, a in enumerate(D4_OPS):
        for j, b in enumerate(D4_OPS):
            result = apply_dihedral(apply_dihedral(probe, a), b)
            match = [k for k, c in enumerate(D4_OPS) if np.array_equal(apply_dihedral(probe, c), result)]
            if not match:
                raise AssertionError(f"D4 not closed for {a} then {b}")
            table[i, j] = match[0]
    return table


class DihedralD4:
    """Random D4 symmetry transform for ``PIL.Image`` inputs."""

    def __init__(self, p: float = 0.5, seed: int | None = None) -> None:
        self.p = float(p)
        self.rng = np.random.default_rng(seed)

    def __call__(self, image):
        if self.rng.random() >= self.p:
            return image
        op = int(self.rng.integers(0, 8))
        arr = np.asarray(image)
        return _to_pil(apply_dihedral(arr, op))


def _to_pil(array: np.ndarray):
    from PIL import Image

    if array.dtype != np.uint8:
        array = np.clip(array, 0, 255).astype(np.uint8)
    return Image.fromarray(array)


def get_transforms(
    image_size: int = 224,
    is_train: bool = True,
    dihedral_p: float = 0.5,
    color_jitter: float = 0.15,
    hue_jitter: float = 0.03,
    erasing_p: float = 0.25,
    seed: int | None = None,
):
    """Build the train or eval transform pipeline for 64x64 -> 224x224 patches.

    Resizing uses bicubic interpolation so ``layer4`` keeps a 7x7 feature grid,
    which matters for Grad-CAM localisation (Section 5.2).
    """
    from torchvision import transforms as T

    if is_train:
        return T.Compose(
            [
                T.Resize((image_size, image_size), interpolation=T.InterpolationMode.BICUBIC),
                DihedralD4(p=dihedral_p, seed=seed),
                T.RandomApply(
                    [
                        T.ColorJitter(
                            brightness=color_jitter,
                            contrast=color_jitter,
                            saturation=color_jitter,
                            hue=hue_jitter,
                        )
                    ],
                    p=0.5,
                ),
                T.ToTensor(),
                T.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
                T.RandomErasing(p=erasing_p, scale=(0.02, 0.06), ratio=(0.5, 2.0), value=0.0),
            ]
        )
    return T.Compose(
        [
            T.Resize((image_size, image_size), interpolation=T.InterpolationMode.BICUBIC),
            T.ToTensor(),
            T.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


def unnormalize(tensor: np.ndarray) -> np.ndarray:
    """Undo ImageNet normalization on a (3, H, W) array for plotting."""
    mean = np.asarray(IMAGENET_MEAN).reshape(3, 1, 1)
    std = np.asarray(IMAGENET_STD).reshape(3, 1, 1)
    return np.clip(tensor * std + mean, 0.0, 1.0)
