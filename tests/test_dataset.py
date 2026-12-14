"""TDD gate: dataset contract, loader batching, manifest isolation."""

from __future__ import annotations

import numpy as np
import pytest

torch = pytest.importorskip("torch")

from src.data.dataset import EuroSATDataset, build_dataloaders, read_rgb  # noqa: E402
from src.data.transforms import get_transforms  # noqa: E402


def test_read_rgb_shape(eurosat_root):
    path = next((eurosat_root / "Forest").glob("*.jpg"))
    image = read_rgb(path)
    assert image.shape == (64, 64, 3)
    assert image.dtype == np.uint8


def test_dataset_item_shapes(manifests):
    dataset = EuroSATDataset(manifests["train"], transform=get_transforms(224, is_train=False))
    image, label = dataset[0]
    assert image.shape == (3, 224, 224)
    assert image.dtype == torch.float32
    assert isinstance(label, int)
    assert 0 <= label <= 9
    assert dataset.labels.dtype == np.int64


def test_dataset_without_transform(manifests):
    dataset = EuroSATDataset(manifests["train"])
    image, _ = dataset[0]
    assert image.shape == (3, 64, 64)
    assert float(image.min()) >= 0.0 and float(image.max()) <= 1.0


def test_dataset_length_matches_manifest(manifests):
    assert len(EuroSATDataset(manifests["val"])) == len(manifests["val"])


def test_dataloader_batches_from_manifests(splits_dir):
    loaders = build_dataloaders(splits_dir, image_size=128, batch_size=4, num_workers=0, with_test=True)
    assert set(loaders) == {"train", "val", "test"}
    images, labels = next(iter(loaders["test"]))
    assert images.shape == (4, 3, 128, 128)
    assert labels.shape == (4,)
    assert labels.dtype == torch.int64


def test_train_loader_covers_manifest(splits_dir):
    loaders = build_dataloaders(splits_dir, image_size=96, batch_size=8, num_workers=0, with_test=False)
    assert len(loaders["train"].dataset) == 96
    seen = sum(batch.shape[0] for batch, _ in loaders["train"])
    assert seen == 96


def test_class_counts_property(manifests):
    counts = EuroSATDataset(manifests["train"]).class_counts
    assert set(counts) == set(manifests["train"]["class_name"].unique())
    assert sum(counts.values()) == len(manifests["train"])
