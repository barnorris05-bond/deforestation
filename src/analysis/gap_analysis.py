"""GFW gap analysis CLI: quadrants, agreement metrics, McNemar, bootstrap, Moran's I."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import pandas as pd

from src.analysis.gap_taxonomy import classify_quadrants, gap_summary
from src.analysis.statistics import bootstrap_total_area
from src.config import load_config
from src.utils.logging import get_logger

log = get_logger("gap")


def write_gap_artifacts(
    df: pd.DataFrame, summary: dict[str, Any], out_dir: str | Path, prefix: str = "gap"
) -> dict[str, str]:
    """Write the tile-level quadrants, summary JSON and a LaTeX metrics table."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)

    enriched = df.copy()
    enriched["gap_quadrant"] = classify_quadrants(
        enriched["dl_deforestation"], enriched["gfw_deforestation"]
    )
    tile_path = out / f"{prefix}_tiles.csv"
    enriched.to_csv(tile_path, index=False)

    summary_path = out / f"{prefix}_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    metrics = summary["metrics"]
    mcnemar = summary["mcnemar"]
    rows = [
        ("IoU", f"{metrics['iou']:.4f}"),
        ("Dice", f"{metrics['dice']:.4f}"),
        ("Omission discrepancy rate", f"{metrics['omission_discrepancy_rate']:.4f}"),
        ("Commission discrepancy rate", f"{metrics['commission_discrepancy_rate']:.4f}"),
        ("McNemar $\\chi^2$", f"{mcnemar['statistic']:.3f}"),
        ("McNemar $p$-value", f"{mcnemar['p_value']:.3e}"),
        ("Q1 tiles", str(summary["quadrant_counts"]["Q1"])),
        ("Q2 tiles", str(summary["quadrant_counts"]["Q2"])),
        ("Q3 tiles", str(summary["quadrant_counts"]["Q3"])),
        ("Q4 tiles", str(summary["quadrant_counts"]["Q4"])),
    ]
    if "morans_i" in summary:
        rows.append(("Moran's $I$", f"{summary['morans_i']['I']:.4f}"))
        rows.append(("Moran permutation $p$", f"{summary['morans_i']['p_value']:.4f}"))
    if "bootstrap_area_ha" in summary:
        boot = summary["bootstrap_area_ha"]
        rows.append((
            "Deforested area (ha)",
            f"{boot['estimate']:.1f} [{boot['lower']:.1f}, {boot['upper']:.1f}]",
        ))

    latex = (
        "\\begin{table}[htbp]\n\\centering\n"
        "\\caption{ResNet50 vs. GFW spatial gap statistics.}\n\\label{tab:gap}\n"
        "\\begin{tabular}{lr}\n\\hline\nMetric & Value \\\\\n\\hline\n"
        + "\n".join(f"{name} & {value} \\\\" for name, value in rows)
        + "\n\\hline\n\\end{tabular}\n\\end{table}\n"
    )
    tex_path = out / f"{prefix}_table.tex"
    tex_path.write_text(latex, encoding="utf-8")
    return {"tiles_csv": str(tile_path), "summary_json": str(summary_path), "table_tex": str(tex_path)}


def run_gap_analysis(
    tiles: pd.DataFrame,
    cfg=None,
    moran_permutations: int | None = None,
    n_boot: int | None = None,
    out_dir: str | Path | None = None,
) -> dict[str, Any]:
    """Compose the full gap report, including bootstrap area uncertainty."""
    cfg = cfg or load_config()
    perms = cfg.analysis.moran_permutations if moran_permutations is None else moran_permutations
    boots = cfg.analysis.n_bootstrap if n_boot is None else n_boot

    summary = gap_summary(tiles, moran_permutations=int(perms), seed=int(cfg.project.seed))
    deforested = tiles.loc[tiles["dl_deforestation"] == 1, "area_hectares"].to_numpy()
    summary["bootstrap_area_ha"] = (
        bootstrap_total_area(
            deforested,
            n_boot=int(boots),
            confidence=float(cfg.analysis.bootstrap_confidence),
            seed=int(cfg.project.seed),
        )
        if deforested.size
        else {"estimate": 0.0, "lower": 0.0, "upper": 0.0, "n_samples": 0}
    )

    out = Path(out_dir) if out_dir else cfg.resolve("evaluation.tables_dir")
    summary["artifacts"] = write_gap_artifacts(tiles, summary, out)
    log.info("Quadrants: %s", summary["quadrant_counts"])
    log.info("IoU %.4f | Dice %.4f | McNemar p=%.3e",
             summary["metrics"]["iou"], summary["metrics"]["dice"], summary["mcnemar"]["p_value"])
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ResNet50 vs. GFW gap analysis")
    parser.add_argument("--config", default=None)
    parser.add_argument("--tiles", default=None, help="CSV of tile predictions from inference")
    parser.add_argument("--checkpoint", default=None)
    parser.add_argument("--t1", default=None, help="T1 GeoTIFF")
    parser.add_argument("--t2", default=None, help="T2 GeoTIFF")
    parser.add_argument("--hansen", default=None, help="Hansen treecover2000/lossyear GeoTIFF")
    parser.add_argument(
        "--calibration",
        default=None,
        help="calibration.json from evaluate.py; applies temperature scaling to the confidences",
    )
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--boot", type=int, default=None)
    parser.add_argument("--permutations", type=int, default=None)
    args = parser.parse_args(argv)

    cfg = load_config(args.config)

    if args.tiles:
        tiles = pd.read_csv(args.tiles)
    elif args.t1 and args.t2 and args.hansen and args.checkpoint:
        from src.geospatial.inference import load_temperature, run_from_files

        temperature = load_temperature(args.calibration) if args.calibration else None
        if temperature is not None:
            log.info("Applying temperature scaling T=%.4f", temperature)
        tiles = run_from_files(
            args.checkpoint, args.t1, args.t2, args.hansen, cfg,
            device=args.device, temperature=temperature,
        )
    else:
        parser.error("Provide --tiles, or --t1/--t2/--hansen/--checkpoint")

    summary = run_gap_analysis(
        tiles, cfg, moran_permutations=args.permutations, n_boot=args.boot
    )
    print(json.dumps({k: v for k, v in summary.items() if k != "artifacts"}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
