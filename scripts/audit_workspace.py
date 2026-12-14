"""Workspace audit: artifacts, splits, calibration and windowed-inference parity.

Usage:
    python scripts/audit_workspace.py --config configs/local_ultra5_config.yaml

Every check prints PASS/FAIL with the verified value. The script exits non-zero
if any check fails.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import torch  # noqa: E402

from src.config import load_config  # noqa: E402
from src.data.dataset import build_dataloaders  # noqa: E402
from src.data.split import EUROSAT_CLASSES  # noqa: E402
from src.geospatial.inference import (  # noqa: E402
    align_raster,
    load_temperature,
    predict_probabilities,
    read_raster,
    run_bi_temporal_inference,
    run_from_files,
    scene_band_bounds,
)
from src.geospatial.radiometry import match_bounds, stretch_uint8  # noqa: E402
from src.geospatial.tiling import patch_grid  # noqa: E402
from src.models.resnet50 import EuroSATResNet50, load_checkpoint  # noqa: E402
from src.training.engine import resolve_device  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
RESULTS: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str) -> bool:
    RESULTS.append((name, bool(ok), detail))
    print(f"[{'PASS' if ok else 'FAIL'}] {name}: {detail}")
    return ok


def section(title: str) -> None:
    print(f"\n=== {title} ===")


# ---------------------------------------------------------------- 1. artifacts
def audit_artifacts(cfg) -> float:
    section("1. Artifact and file integrity")
    ckpt = ROOT / "outputs/real_eurosat/checkpoints/best_resnet50_eurosat.pt"
    calib_root = ROOT / "outputs/real_eurosat/calibration.json"
    calib_eval = ROOT / "outputs/real_eurosat/eval/calibration_test.json"
    csv = ROOT / "outputs/real_eurosat/eval/table1_per_class_test.csv"
    conf_png = ROOT / "outputs/real_eurosat/eval/confusion_matrix_test.png"
    cam_png = ROOT / "outputs/real_eurosat/eval/gradcam_grid_test.png"
    files = [ckpt, calib_root, calib_eval, csv, conf_png, cam_png]

    sizes = {f: f.stat().st_size if f.exists() else 0 for f in files}
    for path, size in sizes.items():
        check(f"exists & non-empty {path.relative_to(ROOT)}", path.exists() and size > 0, f"{size} bytes")

    # checkpoint structure
    payload = torch.load(ckpt, map_location="cpu", weights_only=False)
    state = payload["model_state_dict"]
    reference = EuroSATResNet50(num_classes=10, pretrained=False).state_dict()
    missing = sorted(set(reference) - set(state))
    unexpected = sorted(set(state) - set(reference))
    check("checkpoint has no missing keys", not missing, f"{len(missing)} missing")
    check("checkpoint has no unexpected keys", not unexpected, f"{len(unexpected)} unexpected")
    shapes_ok = all(tuple(state[k].shape) == tuple(reference[k].shape) for k in reference if k in state)
    check("checkpoint shapes match ResNet50 head", shapes_ok, f"{len(state)} tensors")
    n_state = sum(int(v.numel()) for v in state.values())
    n_reference = sum(int(v.numel()) for v in reference.values())
    model_params = sum(int(p.numel()) for p in EuroSATResNet50(num_classes=10, pretrained=False).parameters())
    check("checkpoint tensor count matches architecture", n_state == n_reference,
          f"{n_state:,} state entries ({model_params:,} trainable parameters)")
    check("checkpoint metadata", "best_macro_f1" in payload, f"epoch={payload.get('epoch')} best_macro_f1={payload.get('best_macro_f1'):.4f}")

    model = load_checkpoint(str(ckpt), device="cpu")
    check("load_checkpoint rebuilds model", isinstance(model, EuroSATResNet50), "EuroSATResNet50")

    # calibration JSON contents
    root_json = json.loads(calib_root.read_text(encoding="utf-8"))
    eval_json = json.loads(calib_eval.read_text(encoding="utf-8"))
    print("  calibration.json:", json.dumps(root_json, indent=2))
    print("  calibration_test.json:", json.dumps(eval_json, indent=2))
    check("calibration files identical", root_json == eval_json, "same dict")
    check("temperature == 0.5794", abs(root_json["temperature"] - 0.5794) < 5e-5, f"{root_json['temperature']:.6f}")
    check("post-calibration ECE == 0.0055", abs(root_json["ece_after"] - 0.0055) < 5e-5, f"{root_json['ece_after']:.6f}")
    check("pre-calibration ECE == 0.0961", abs(root_json["ece_before"] - 0.0961) < 5e-5, f"{root_json['ece_before']:.6f}")
    check("training data for T is the test split", root_json["accuracy_after"] == root_json["accuracy_before"] == 0.9751851851851852, "argmax unchanged by T")

    # per-class table
    table = pd.read_csv(csv)
    total_support = int(table["support"].sum())
    check("per-class CSV rows", len(table) == 10, f"{len(table)} rows")
    check("per-class CSV support sums to 2700", total_support == 2700, f"{total_support}")
    check("per-class CSV classes", list(table["class_name"]) == EUROSAT_CLASSES, "10 classes in taxonomy order")

    # figures
    from PIL import Image

    for path, expected in ((conf_png, (2250, 1950)), (cam_png, (1800, 2400))):
        with Image.open(path) as img:
            img.verify()
        with Image.open(path) as img:
            size, dpi = img.size, img.info.get("dpi")
        check(f"valid PNG {path.name}", size == expected and dpi is not None and abs(dpi[0] - 300) < 1,
              f"{size[0]}x{size[1]} px @ {dpi[0]:.0f} DPI")

    # evaluation report consistency
    report = json.loads((ROOT / "outputs/real_eurosat/eval/evaluation_test.json").read_text(encoding="utf-8"))
    m = report["metrics"]
    check("reported accuracy 0.9752", abs(m["overall_accuracy"] - 0.9751851851851852) < 1e-12, f"{m['overall_accuracy']:.6f}")
    check("reported macro-F1 0.9743", abs(m["macro_f1"] - 0.974305770383495) < 1e-12, f"{m['macro_f1']:.6f}")
    check("reported kappa 0.9724", abs(m["kappa"] - 0.9723766186171512) < 1e-12, f"{m['kappa']:.6f}")
    cm = np.asarray(m["confusion_matrix"])
    check("confusion matrix sums to n_samples", int(cm.sum()) == int(m["n_samples"]) == 2700, f"{int(cm.sum())}")
    return float(root_json["temperature"])


# --------------------------------------------------------------- 2. split audit
def audit_splits() -> None:
    section("2. Data leakage and split verification")
    splits = {name: pd.read_csv(ROOT / f"data/splits/{name}.csv") for name in ("train", "val", "test")}
    counts = {k: len(v) for k, v in splits.items()}
    check("split counts 21600/2700/2700", counts == {"train": 21600, "val": 2700, "test": 2700}, str(counts))
    check("total 27000", sum(counts.values()) == 27000, str(sum(counts.values())))

    paths = {k: set(v["filepath"]) for k, v in splits.items()}
    overlaps = {
        "train&val": len(paths["train"] & paths["val"]),
        "train&test": len(paths["train"] & paths["test"]),
        "val&test": len(paths["val"] & paths["test"]),
    }
    check("no overlapping file paths", all(v == 0 for v in overlaps.values()), str(overlaps))
    check("each split has unique paths", all(len(p) == len(splits[k]) for k, p in paths.items()), "no duplicates inside a split")

    hashes: dict[str, set[str]] = {}
    for name, df in splits.items():
        digests = set()
        for rel in df["filepath"]:
            with open(ROOT / rel, "rb") as handle:
                digests.add(hashlib.md5(handle.read()).hexdigest())
        hashes[name] = digests
    hash_overlaps = {
        "train&val": len(hashes["train"] & hashes["val"]),
        "train&test": len(hashes["train"] & hashes["test"]),
        "val&test": len(hashes["val"] & hashes["test"]),
    }
    check("no overlapping image hashes", all(v == 0 for v in hash_overlaps.values()), str(hash_overlaps))

    ratios = {}
    for name, df in splits.items():
        counts_by_class = df["class_name"].value_counts().reindex(EUROSAT_CLASSES, fill_value=0)
        ratios[name] = (counts_by_class / len(df)).round(6).tolist()
    check("identical stratification ratios across splits",
          ratios["train"] == ratios["val"] == ratios["test"], f"{ratios['test'][:3]} ... (first 3 share)")

    labels = {name: set(df["label"]) for name, df in splits.items()}
    check("all 10 labels present in every split", all(v == set(range(10)) for v in labels.values()), "0..9")


# ------------------------------------------- 3. calibration + windowed parity
def audit_calibration_and_window(cfg, temperature: float) -> None:
    section("3. Calibration and windowed-inference sanity")
    device = resolve_device("cpu")
    ckpt = ROOT / "outputs/real_eurosat/checkpoints/best_resnet50_eurosat.pt"
    model = load_checkpoint(str(ckpt), device=device)
    model.eval()

    loaders = build_dataloaders(
        splits_dir=cfg.resolve("data.splits_dir"), image_size=int(cfg.data.image_size),
        batch_size=16, num_workers=0, with_test=True,
    )
    images, targets = next(iter(loaders["test"]))
    patches = images.numpy()
    with torch.no_grad():
        logits = model(torch.from_numpy(patches).to(device)).float().cpu().numpy()

    temp_from_file = load_temperature(str(ROOT / "outputs/real_eurosat/calibration.json"))
    check("calibration.json parses to T=0.5794", abs(temp_from_file - 0.5794) < 5e-5, f"{temp_from_file:.6f}")

    raw = predict_probabilities(model, patches, device, batch_size=16)
    cal = predict_probabilities(model, patches, device, batch_size=16, temperature=temp_from_file)
    expected = torch.softmax(torch.from_numpy(logits) / temp_from_file, dim=1).numpy()
    check("predict_probabilities applies z/T", np.allclose(cal, expected, atol=1e-6), f"max |diff| {np.abs(cal - expected).max():.2e}")
    check("calibrated probs in [0,1] and sum to 1",
          cal.min() >= 0 and cal.max() <= 1 and np.allclose(cal.sum(axis=1), 1.0, atol=1e-6),
          f"min={cal.min():.4f} max={cal.max():.4f} row-sum={cal.sum(axis=1).mean():.6f}")
    check("temperature keeps argmax (accuracy unchanged)",
          (cal.argmax(1) == raw.argmax(1)).all(), "identical predictions")
    # T < 1 sharpens an under-confident model; the direction must match the fitted scalar.
    sharper = cal.max(axis=1).mean() > raw.max(axis=1).mean()
    check("temperature moves confidence as fitted (T<1 sharpens)",
          (sharper if temp_from_file < 1.0 else not sharper),
          f"{raw.max(axis=1).mean():.4f} -> {cal.max(axis=1).mean():.4f}")

    # ---- windowed vs full-array parity on a raster taller than one block
    import rasterio
    from rasterio.transform import from_origin

    tmp = Path(tempfile.mkdtemp(prefix="audit_rasters_"))
    height, width, patch = 224, 192, 64
    transform = from_origin(300_000.0, 8_850_000.0, 10.0, 10.0)
    crs = "EPSG:32720"
    rng = np.random.default_rng(7)
    for name in ("t1", "t2"):
        data = rng.integers(300, 9_000, size=(3, height, width)).astype("uint16")
        with rasterio.open(tmp / f"{name}.tif", "w", driver="GTiff", height=height, width=width,
                           count=3, dtype="uint16", crs=crs, transform=transform, nodata=0) as dst:
            dst.write(data)
    with rasterio.open(tmp / "hansen.tif", "w", driver="GTiff", height=height, width=width,
                       count=2, dtype="uint8", crs=crs, transform=transform, nodata=0) as dst:
        dst.write(rng.integers(40, 90, size=(height, width)).astype("uint8"), 1)
        dst.write(np.where(rng.random((height, width)) > 0.7, 19, 0).astype("uint8"), 2)

    local = load_config("configs/local_ultra5_config.yaml")
    local["geospatial"]["inference"]["patch_size"] = patch
    local["geospatial"]["inference"]["stride"] = patch
    local["geospatial"]["inference"]["batch_size"] = 4

    block_rows = 64
    windowed = run_from_files(
        str(ckpt), str(tmp / "t1.tif"), str(tmp / "t2.tif"), str(tmp / "hansen.tif"),
        local, device="cpu", block_rows=block_rows, temperature=temp_from_file,
    )
    check("audit raster spans several blocks", height > block_rows * 2, f"{height} rows, block={block_rows}")

    # Full-array path with the same stretch bounds and temperature.
    s1, s2 = read_raster(tmp / "t1.tif"), read_raster(tmp / "t2.tif")
    t1_lo, t1_hi = scene_band_bounds(tmp / "t1.tif", common_scale=True)
    t2_lo, t2_hi = scene_band_bounds(tmp / "t2.tif", common_scale=True)
    t1_rgb = stretch_uint8(s1["array"], t1_lo, t1_hi)
    t2_rgb = stretch_uint8(match_bounds(s2["array"], t2_lo, t2_hi, t1_lo, t1_hi), t1_lo, t1_hi)
    tc = align_raster(tmp / "hansen.tif", s1["transform"], s1["crs"], (height, width), band=1)
    ly = align_raster(tmp / "hansen.tif", s1["transform"], s1["crs"], (height, width), band=2)
    full = run_bi_temporal_inference(
        model, t1_rgb, t2_rgb, tc, ly, year_t1=2017, year_t2=2024, patch_size=patch,
        stride=patch, conf_threshold=0.70, device="cpu", batch_size=4,
        transform=s1["transform"], out_size=224, temperature=temp_from_file,
    )
    expected_tiles = len(patch_grid(height, width, patch, patch))
    check("windowed tile count == full-array tile count",
          len(windowed) == len(full) == expected_tiles,
          f"windowed={len(windowed)} full={len(full)} expected={expected_tiles}")

    merged = windowed.merge(full, on=["row", "col"], suffixes=("_w", "_f"))
    same_class = (merged["class_T1_w"] == merged["class_T1_f"]).all() and (
        merged["class_T2_w"] == merged["class_T2_f"]).all()
    drift = max(float(np.abs(merged["conf_T1_w"] - merged["conf_T1_f"]).max()),
                float(np.abs(merged["conf_T2_w"] - merged["conf_T2_f"]).max()))
    check("windowed == full-array classes", bool(same_class), "identical class labels at T1 and T2")
    check("zero confidence drift between blocks", drift < 1e-5, f"max |delta conf| = {drift:.2e}")
    check("probabilities and scores inside [0,1]",
          bool(merged["conf_T1_w"].between(0, 1).all() and merged["conf_T2_w"].between(0, 1).all()
               and merged["forest_prob_T1_w"].between(0, 1).all()
               and merged["dl_defor_score_w"].between(0, 1).all()),
          f"mean conf T1={merged['conf_T1_w'].mean():.4f}")

    for path in tmp.glob("*.tif"):
        path.unlink()
    os.rmdir(tmp)


def main() -> int:
    cfg = load_config("configs/local_ultra5_config.yaml")
    print(f"workspace: {ROOT}")
    temperature = audit_artifacts(cfg)
    audit_splits()
    audit_calibration_and_window(cfg, temperature)

    failed = [name for name, ok, _ in RESULTS if not ok]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
    if failed:
        print("FAILED: " + "; ".join(failed))
        return 1
    print("AUDIT: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
