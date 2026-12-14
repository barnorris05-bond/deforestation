"""PyTorch Dataset and DataLoader builders for EuroSAT RGB patches."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import torch
from PIL import Image
from torch import Tensor
from torch.utils.data import DataLoader, Dataset

from src.data.split import EUROSAT_CLASSES, load_manifest
from src.data.transforms import get_transforms
from src.utils.seed import get_generator


def read_rgb(image_path: str | Path) -> np.ndarray:
    """Read an image as an (H, W, 3) uint8 RGB array."""
    with Image.open(image_path) as img:
        return np.asarray(img.convert("RGB"), dtype=np.uint8)


class EuroSATDataset(Dataset):
    """Manifest-backed dataset returning ``(image_tensor, label)`` pairs."""

    def __init__(self, manifest: pd.DataFrame | str | Path, transform: Any = None) -> None:
        self.df = load_manifest(manifest) if isinstance(manifest, (str, Path)) else manifest
        self.filepaths = self.df["filepath"].to_numpy()
        self.labels = self.df["label"].to_numpy().astype(np.int64)
        self.transform = transform

    def __len__(self) -> int:
        return len(self.df)

    def __getitem__(self, idx: int) -> tuple[Tensor, int]:
        rgb = read_rgb(self.filepaths[idx])
        if self.transform is not None:
            image = self.transform(Image.fromarray(rgb))
        else:
            image = torch.from_numpy(np.ascontiguousarray(rgb.transpose(2, 0, 1))).float() / 255.0
        return image, int(self.labels[idx])

    @property
    def class_counts(self) -> dict[str, int]:
        return self.df["class_name"].value_counts().reindex(EUROSAT_CLASSES, fill_value=0).to_dict()


def build_dataloaders(
    splits_dir: str | Path,
    image_size: int = 224,
    batch_size: int = 64,
    num_workers: int = 0,
    seed: int = 42,
    augmentation: dict | None = None,
    with_test: bool = True,
) -> dict[str, DataLoader]:
    """Create train/val (and optional test) loaders from CSV manifests."""
    aug = augmentation or {}
    splits = Path(splits_dir)
    loader_kwargs: dict[str, Any] = {
        "batch_size": batch_size,
        "num_workers": num_workers,
        "pin_memory": torch.cuda.is_available(),
        "persistent_workers": num_workers > 0,
    }

    loaders: dict[str, DataLoader] = {}
    for split in ("train", "val", "test"):
        manifest = splits / f"{split}.csv"
        if not manifest.exists() or (split == "test" and not with_test):
            continue
        transform = get_transforms(
            image_size=image_size,
            is_train=(split == "train"),
            dihedral_p=aug.get("dihedral_p", 0.5),
            color_jitter=aug.get("color_jitter", 0.15),
            hue_jitter=aug.get("hue_jitter", 0.03),
            erasing_p=aug.get("erasing_p", 0.25),
            seed=seed if split == "train" else None,
        )
        dataset = EuroSATDataset(manifest, transform=transform)
        loaders[split] = DataLoader(
            dataset,
            shuffle=(split == "train"),
            generator=get_generator(seed) if split == "train" else None,
            drop_last=False,
            **loader_kwargs,
        )
    return loaders


def dataset_from_frames(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    test_df: pd.DataFrame,
    image_size: int = 224,
    seed: int = 42,
) -> tuple[dict[str, EuroSATDataset], dict[str, Any]]:
    """Build in-memory datasets from DataFrames (used by tests and notebooks)."""
    aug = dict(dihedral_p=0.5, color_jitter=0.15, hue_jitter=0.03, erasing_p=0.25)
    train_tf = get_transforms(image_size, True, seed=seed, **aug)
    eval_tf = get_transforms(image_size, False)
    return (
        {
            "train": EuroSATDataset(train_df, train_tf),
            "val": EuroSATDataset(val_df, eval_tf),
            "test": EuroSATDataset(test_df, eval_tf),
        },
        {"train": train_tf, "val": eval_tf},
    )
