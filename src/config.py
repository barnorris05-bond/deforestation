"""Typed access to ``configs/experiment_config.yaml``.

The config is loaded once into a plain dict with attribute-style access so that
scripts and tests share exactly the same defaults.
"""

from __future__ import annotations

import copy
from pathlib import Path
from typing import Any

import yaml

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG_PATH = PROJECT_ROOT / "configs" / "experiment_config.yaml"

DEFAULTS: dict[str, Any] = {
    "project": {"name": "deforestation-resnet50", "output_root": "outputs", "seed": 42},
    "data": {
        "eurosat_root": "data/raw/EuroSAT_RGB",
        "splits_dir": "data/splits",
        "image_size": 224,
        "train_ratio": 0.80,
        "val_ratio": 0.10,
        "test_ratio": 0.10,
        "batch_size": 64,
        "num_workers": 0,
        "augmentation": {
            "color_jitter": 0.15,
            "hue_jitter": 0.03,
            "erasing_p": 0.25,
            "dihedral_p": 0.5,
        },
    },
    "model": {"arch": "resnet50", "num_classes": 10, "dropout": 0.4, "pretrained": True},
    "training": {
        "phase1": {"epochs": 5, "lr_head": 1e-3, "weight_decay": 1e-2},
        "phase2": {
            "epochs": 20,
            "lr_early": 1e-5,
            "lr_late": 1e-4,
            "lr_head": 3e-4,
            "weight_decay": 1e-2,
            "eta_min": 1e-6,
            "early_stop_patience": 7,
        },
        "loss": {"label_smoothing": 0.1},
        "grad_clip_norm": 1.0,
        "amp": True,
        "checkpoint_dir": "outputs/checkpoints",
    },
    "evaluation": {
        "num_bins": 15,
        "ece_threshold": 0.03,
        "batch_size": 128,
        "figures_dir": "outputs/figures",
        "tables_dir": "outputs/tables",
    },
    "geospatial": {
        "aoi": {"name": "rondonia_brazil", "bbox": [-63.5, -10.8, -62.5, -9.8], "utm_crs": "EPSG:32720"},
        "season": {"start": "07-01", "end": "09-30"},
        "years": {"t1": 2017, "t2": 2024},
        "sentinel2": {
            "collection": "COPERNICUS/S2_SR_HARMONIZED",
            "cloud_probability_collection": "COPERNICUS/S2_CLOUD_PROBABILITY",
            "max_cloud_percent": 25,
            "cloud_prob_threshold": 20,
            "gsd": 10,
        },
        "hansen": {
            "dataset": "UMD/hansen/global_forest_change_2024_v1_12",
            "gsd": 30,
            "treecover_threshold": 30,
            "loss_fraction_threshold": 0.20,
        },
        "inference": {
            "patch_size": 64,
            "stride": 64,
            "conf_threshold": 0.70,
            "batch_size": 32,
            "block_rows": 1024,
        },
        "drive_folder": "Deforestation_ML_Research",
    },
    "analysis": {
        "n_bootstrap": 10000,
        "bootstrap_confidence": 0.95,
        "alpha": 0.05,
        "moran_permutations": 999,
    },
}


class Config(dict):
    """Nested dict with ``cfg.path.to.value`` access and dot-path helpers."""

    def __getattr__(self, item: str) -> Any:
        try:
            value = self[item]
        except KeyError as exc:
            raise AttributeError(item) from exc
        return Config(value) if isinstance(value, dict) else value

    def get_path(self, dotted: str, default: Any = None) -> Any:
        """Read ``"geo.spatial.aoi"``-style paths without raising on missing keys."""
        node: Any = self
        for key in dotted.split("."):
            if not isinstance(node, dict) or key not in node:
                return default
            node = node[key]
        return node

    def resolve(self, dotted: str) -> Path:
        """Resolve a config path relative to the project root."""
        value = self.get_path(dotted)
        if value is None:
            raise KeyError(f"Config path not found: {dotted}")
        path = Path(value)
        return path if path.is_absolute() else PROJECT_ROOT / path


def _deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    merged = copy.deepcopy(base)
    for key, value in (override or {}).items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _deep_merge(merged[key], value)
        else:
            merged[key] = value
    return merged


def load_config(path: str | Path | None = None) -> Config:
    """Load the YAML config and merge it over the built-in defaults."""
    cfg_path = Path(path) if path is not None else DEFAULT_CONFIG_PATH
    if not cfg_path.is_absolute():
        cfg_path = PROJECT_ROOT / cfg_path
    overrides: dict[str, Any] = {}
    if cfg_path.exists():
        with cfg_path.open("r", encoding="utf-8") as handle:
            overrides = yaml.safe_load(handle) or {}
    return Config(_deep_merge(DEFAULTS, overrides))


def output_dir(cfg: Config) -> Path:
    """Return the project output root, created if missing."""
    root = Path(cfg.project.output_root)
    root = root if root.is_absolute() else PROJECT_ROOT / root
    root.mkdir(parents=True, exist_ok=True)
    return root
