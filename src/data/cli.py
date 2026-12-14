"""Data preparation CLI: index EuroSAT and write stratified manifests."""

from __future__ import annotations

import argparse
from pathlib import Path

from src.config import load_config
from src.data.split import audit_manifests, build_stratified_splits, manifest_summary
from src.utils.logging import get_logger
from src.utils.seed import seed_everything

log = get_logger("prepare")


def main_prepare(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build stratified EuroSAT manifests")
    parser.add_argument("--config", default=None, help="Path to experiment_config.yaml")
    parser.add_argument("--eurosat-root", default=None, help="Override EuroSAT_RGB directory")
    parser.add_argument("--output-dir", default=None, help="Override manifest output directory")
    args = parser.parse_args(argv)

    cfg = load_config(args.config)
    seed_everything(cfg.project.seed)

    root = args.eurosat_root or cfg.resolve("data.eurosat_root")
    out = Path(args.output_dir) if args.output_dir else cfg.resolve("data.splits_dir")

    train_df, val_df, test_df = build_stratified_splits(
        root,
        out,
        train_ratio=cfg.data.train_ratio,
        val_ratio=cfg.data.val_ratio,
        test_ratio=cfg.data.test_ratio,
        seed=cfg.project.seed,
    )
    report = audit_manifests(train_df, val_df, test_df)
    log.info("Split sizes: %s", report["sizes"])
    log.info("Leakage free: %s", report["no_leakage"])
    summary = manifest_summary(train_df)
    if summary is not None:
        log.info("Train class distribution:\n%s", summary.to_string(index=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main_prepare())
