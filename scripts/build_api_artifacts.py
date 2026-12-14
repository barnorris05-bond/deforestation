"""Build precomputed research metrics, spatial GeoJSON, and Grad-CAM artifact bundles.

Outputs clean validated JSON/GeoJSON payloads into both:
  - showcase/public/data/api/
  - backend/artifacts/

Usage:
    python scripts/build_api_artifacts.py
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import torch  # noqa: E402
from PIL import Image  # noqa: E402

from src.data.split import CLASS_TO_IDX, EUROSAT_CLASSES  # noqa: E402
from src.data.transforms import get_transforms  # noqa: E402
from src.geospatial.transitions import transition_matrix  # noqa: E402
from src.models.gradcam import GradCAM, overlay_heatmap  # noqa: E402
from src.models.resnet50 import load_checkpoint  # noqa: E402

REPRESENTATIVE_CLASSES = [
    "Forest",
    "AnnualCrop",
    "Pasture",
    "Industrial",
    "Residential",
]


def _encode_png_data_uri(img_rgb_uint8: np.ndarray) -> str:
    buf = io.BytesIO()
    Image.fromarray(img_rgb_uint8, mode="RGB").save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def build_metrics_summary(eval_dir: Path, calibration_path: Path) -> dict[str, Any]:
    eval_data = json.loads((eval_dir / "evaluation_test.json").read_text(encoding="utf-8"))
    calib_data = json.loads(calibration_path.read_text(encoding="utf-8"))
    per_class_df = pd.read_csv(eval_dir / "table1_per_class_test.csv")

    metrics = eval_data["metrics"]
    per_class = [
        {
            "label": int(row["label"]),
            "class_name": str(row["class_name"]),
            "precision": round(float(row["precision"]), 6),
            "recall": round(float(row["recall"]), 6),
            "f1": round(float(row["f1"]), 6),
            "iou": round(float(row["iou"]), 6),
            "support": int(round(float(row["support"]))),
        }
        for _, row in per_class_df.iterrows()
    ]

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "split": str(eval_data.get("split", "test")),
        "architecture": "ResNet50 (Two-Phase Differential Transfer Learning)",
        "total_parameters": 24562762,
        "dataset": {
            "name": "EuroSAT RGB (Sentinel-2)",
            "total_patches": 27000,
            "splits": {"train": 21600, "val": 2700, "test": 2700},
            "gsd_meters": 10.0,
            "patch_pixels": 64,
            "tile_physical_meters": 640,
            "tile_area_hectares": 40.96,
        },
        "accuracy": round(float(metrics["overall_accuracy"]), 6),
        "macro_f1": round(float(metrics["macro_f1"]), 6),
        "micro_f1": round(float(metrics["micro_f1"]), 6),
        "cohen_kappa": round(float(metrics["kappa"]), 6),
        "n_samples": int(metrics["n_samples"]),
        "temperature": round(float(calib_data["temperature"]), 6),
        "ece_before": round(float(calib_data["ece_before"]), 6),
        "ece_after": round(float(calib_data["ece_after"]), 6),
        "nll_before": round(float(calib_data["nll_before"]), 6),
        "nll_after": round(float(calib_data["nll_after"]), 6),
        "n_bins": int(calib_data.get("n_bins", 15)),
        "per_class": per_class,
        "classes": list(EUROSAT_CLASSES),
        "confusion_matrix": metrics["confusion_matrix"],
        "normalized_confusion_matrix": eval_data.get("normalized_confusion_matrix", []),
    }


def build_gap_artifacts(eval_dir: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    gap_summary_path = eval_dir / "gap_summary.json"
    gap_tiles_path = eval_dir / "gap_tiles.csv"
    if not gap_summary_path.exists():
        gap_summary_path = ROOT / "outputs/tables/gap_summary.json"
    if not gap_tiles_path.exists():
        gap_tiles_path = ROOT / "outputs/tables/gap_tiles.csv"

    gap_summary = json.loads(gap_summary_path.read_text(encoding="utf-8"))
    tiles_df = pd.read_csv(gap_tiles_path)

    idx_t1 = [CLASS_TO_IDX[str(c)] for c in tiles_df["class_T1"]]
    idx_t2 = [CLASS_TO_IDX[str(c)] for c in tiles_df["class_T2"]]
    trans_counts = transition_matrix(idx_t1, idx_t2, num_classes=len(EUROSAT_CLASSES))
    tile_ha = float(gap_summary.get("tile_area_ha", 40.96))
    trans_area = (trans_counts.astype(np.float64) * tile_ha).round(2)

    summary_payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "aoi": {
            "region": "Rondônia, Brazil",
            "crs": "EPSG:32720",
            "t1_year": 2017,
            "t2_year": 2024,
        },
        "n_tiles": int(gap_summary["n_tiles"]),
        "tile_area_ha": tile_ha,
        "quadrant_counts": gap_summary["quadrant_counts"],
        "quadrant_area_ha": gap_summary["quadrant_area_ha"],
        "quadrant_descriptions": gap_summary["quadrant_descriptions"],
        "metrics": gap_summary["metrics"],
        "mcnemar": gap_summary["mcnemar"],
        "morans_i": gap_summary.get("morans_i"),
        "bootstrap_area_ha": gap_summary.get("bootstrap_area_ha"),
        "driver_attribution_Q1": gap_summary.get("driver_attribution_Q1", {}),
        "change_score_auc": gap_summary.get("change_score_auc"),
        "transition_classes": list(EUROSAT_CLASSES),
        "transition_matrix_counts": trans_counts.tolist(),
        "transition_matrix_area_ha": trans_area.tolist(),
    }

    # Half-width of a 640m tile in degrees around -10 deg latitude (~0.0029 deg)
    half_deg = 0.00288
    features: list[dict[str, Any]] = []
    for idx, row in tiles_df.iterrows():
        lon = float(row["utm_x"])
        lat = float(row["utm_y"])
        # Handle UTM meters fallback if coordinates are large projected meters
        if abs(lon) > 180 or abs(lat) > 90:
            geom: dict[str, Any] = {"type": "Point", "coordinates": [lon, lat]}
        else:
            geom = {
                "type": "Polygon",
                "coordinates": [[
                    [round(lon - half_deg, 6), round(lat - half_deg, 6)],
                    [round(lon + half_deg, 6), round(lat - half_deg, 6)],
                    [round(lon + half_deg, 6), round(lat + half_deg, 6)],
                    [round(lon - half_deg, 6), round(lat + half_deg, 6)],
                    [round(lon - half_deg, 6), round(lat - half_deg, 6)],
                ]],
            }

        features.append(
            {
                "type": "Feature",
                "id": int(idx),
                "geometry": geom,
                "properties": {
                    "row": int(row["row"]),
                    "col": int(row["col"]),
                    "class_T1": str(row["class_T1"]),
                    "conf_T1": round(float(row["conf_T1"]), 4),
                    "forest_prob_T1": round(float(row["forest_prob_T1"]), 4),
                    "class_T2": str(row["class_T2"]),
                    "conf_T2": round(float(row["conf_T2"]), 4),
                    "dl_deforestation": int(row["dl_deforestation"]),
                    "dl_defor_score": round(float(row["dl_defor_score"]), 4),
                    "change_category": str(row["change_category"]),
                    "gfw_baseline_forest_frac": round(
                        float(row["gfw_baseline_forest_frac"]), 4
                    ),
                    "gfw_loss_frac": round(float(row["gfw_loss_frac"]), 4),
                    "gfw_deforestation": int(row["gfw_deforestation"]),
                    "gap_quadrant": str(row["gap_quadrant"]),
                    "area_hectares": float(row["area_hectares"]),
                    "center": [round(lon, 6), round(lat, 6)],
                },
            }
        )

    geojson_payload = {
        "type": "FeatureCollection",
        "name": "rondonia_gfw_gap_quadrants_sample",
        "properties": {
            "crs": "OGC:CRS84",
            "source_utm_crs": "EPSG:32720",
            "tile_area_ha": tile_ha,
            "n_tiles": len(features),
        },
        "features": features,
    }
    return summary_payload, geojson_payload


def build_gradcam_samples(
    checkpoint_path: Path,
    calibration_path: Path,
    splits_csv: Path,
    image_size: int = 128,
) -> dict[str, Any]:
    calib = json.loads(calibration_path.read_text(encoding="utf-8"))
    temperature = float(calib["temperature"])

    model = load_checkpoint(str(checkpoint_path), device="cpu", pretrained=False)
    model.eval()
    transform = get_transforms(image_size=image_size, is_train=False)
    df = pd.read_csv(splits_csv)

    samples: list[dict[str, Any]] = []
    with GradCAM(model) as cam:
        for cls_name in REPRESENTATIVE_CLASSES:
            subset = df[df["class_name"] == cls_name]
            if subset.empty:
                continue
            row = subset.iloc[0]
            img_path = Path(str(row["filepath"]))
            if not img_path.exists():
                candidate = ROOT / "data/raw/EuroSAT_RGB" / cls_name / img_path.name
                if candidate.exists():
                    img_path = candidate

            with Image.open(img_path) as img:
                rgb_resized = img.convert("RGB").resize(
                    (image_size, image_size), Image.Resampling.BICUBIC
                )
                rgb_float = np.asarray(rgb_resized, dtype=np.float32) / 255.0
                input_tensor = transform(img.convert("RGB")).unsqueeze(0)

            with torch.no_grad():
                logits = model(input_tensor)
                probs = torch.softmax(logits / temperature, dim=1)[0].cpu().numpy()

            pred_idx = int(np.argmax(probs))
            pred_name = EUROSAT_CLASSES[pred_idx]
            heatmap = cam.generate_heatmap(input_tensor, target_class=pred_idx).numpy()
            overlay_float = overlay_heatmap(rgb_float, heatmap, alpha=0.45)

            orig_uint8 = np.clip(rgb_float * 255.0, 0, 255).astype(np.uint8)
            overlay_uint8 = np.clip(overlay_float * 255.0, 0, 255).astype(np.uint8)

            samples.append(
                {
                    "id": img_path.stem,
                    "filename": img_path.name,
                    "true_class": cls_name,
                    "predicted_class": pred_name,
                    "calibrated_confidence": round(float(probs[pred_idx]), 6),
                    "target_layer": "layer4[-1].conv3",
                    "image_size": image_size,
                    "original_png_b64": _encode_png_data_uri(orig_uint8),
                    "gradcam_overlay_b64": _encode_png_data_uri(overlay_uint8),
                }
            )

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "temperature": round(temperature, 6),
        "target_layer": "layer4[-1].conv3",
        "samples": samples,
    }


def write_artifacts(
    eval_dir: Path,
    checkpoint_path: Path,
    calibration_path: Path,
    splits_csv: Path,
    destinations: list[Path],
) -> None:
    metrics_summary = build_metrics_summary(eval_dir, calibration_path)
    gap_summary, gap_geojson = build_gap_artifacts(eval_dir)
    gradcam_samples = build_gradcam_samples(
        checkpoint_path=checkpoint_path,
        calibration_path=calibration_path,
        splits_csv=splits_csv,
    )

    files = {
        "metrics_summary.json": metrics_summary,
        "gap_analysis_summary.json": gap_summary,
        "quadrants_sample.geojson": gap_geojson,
        "gradcam_samples.json": gradcam_samples,
    }

    for dest in destinations:
        dest.mkdir(parents=True, exist_ok=True)
        for name, payload in files.items():
            out_file = dest / name
            out_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            print(f"[OK] Wrote {out_file.relative_to(ROOT)} ({out_file.stat().st_size:,} bytes)")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build API JSON and GeoJSON artifacts")
    parser.add_argument("--eval-dir", type=Path, default=ROOT / "outputs/real_eurosat/eval")
    parser.add_argument(
        "--checkpoint",
        type=Path,
        default=ROOT / "outputs/real_eurosat/checkpoints/best_resnet50_eurosat.pt",
    )
    parser.add_argument(
        "--calibration",
        type=Path,
        default=ROOT / "outputs/real_eurosat/calibration.json",
    )
    parser.add_argument("--splits", type=Path, default=ROOT / "data/splits/test.csv")
    args = parser.parse_args()

    destinations = [
        ROOT / "showcase/public/data/api",
        ROOT / "backend/artifacts",
    ]
    write_artifacts(
        eval_dir=args.eval_dir,
        checkpoint_path=args.checkpoint,
        calibration_path=args.calibration,
        splits_csv=args.splits,
        destinations=destinations,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
