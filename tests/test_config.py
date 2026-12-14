"""TDD gate: config loading, defaults, dot-path access and seed determinism."""

from __future__ import annotations

import random

import numpy as np
import pytest

from src.config import DEFAULT_CONFIG_PATH, PROJECT_ROOT, load_config
from src.utils.seed import seed_everything, seeded_rng


def test_default_config_loads():
    cfg = load_config()
    assert cfg.project.seed == 42
    assert cfg.data.train_ratio + cfg.data.val_ratio + cfg.data.test_ratio == pytest.approx(1.0)
    assert cfg.geospatial.inference.patch_size == 64
    assert cfg.geospatial.aoi.utm_crs == "EPSG:32720"


def test_config_file_exists():
    assert DEFAULT_CONFIG_PATH.exists()


def test_get_path_and_default():
    cfg = load_config()
    assert cfg.get_path("geospatial.years.t1") == 2017
    assert cfg.get_path("does.not.exist", "fallback") == "fallback"
    with pytest.raises(AttributeError):
        _ = cfg.not_a_section


def test_resolve_returns_absolute_paths():
    cfg = load_config()
    path = cfg.resolve("data.splits_dir")
    assert path.is_absolute()
    assert str(path).startswith(str(PROJECT_ROOT))


def test_override_merges_with_defaults(tmp_path):
    custom = tmp_path / "custom.yaml"
    custom.write_text("project:\n  seed: 7\nmodel:\n  dropout: 0.2\n", encoding="utf-8")
    cfg = load_config(custom)
    assert cfg.project.seed == 7
    assert cfg.model.dropout == pytest.approx(0.2)
    assert cfg.model.num_classes == 10  # default preserved


def test_seed_everything_is_deterministic():
    seed_everything(123)
    first = (random.random(), np.random.rand(), seeded_rng(1).random())
    seed_everything(123)
    second = (random.random(), np.random.rand(), seeded_rng(1).random())
    assert first == second


def test_seeded_rng_is_isolated_from_global_state():
    seed_everything(5)
    baseline = np.random.rand()
    seeded_rng(99).random()
    seed_everything(5)
    assert np.random.rand() == pytest.approx(baseline)


def test_torch_seed_applied():
    torch = pytest.importorskip("torch")
    seed_everything(11)
    a = torch.randn(3)
    seed_everything(11)
    b = torch.randn(3)
    assert torch.equal(a, b)
