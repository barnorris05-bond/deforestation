"""Evaluation CLI: ``python -m src.evaluation.cli --checkpoint outputs/checkpoints/best.pt``."""

from __future__ import annotations

import argparse
import json

from src.config import load_config
from src.evaluation.evaluate import run_evaluation


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Evaluate a locked ResNet50 checkpoint")
    parser.add_argument("--config", default=None)
    parser.add_argument("--checkpoint", default=None)
    parser.add_argument("--split", default="test", choices=["val", "test"])
    parser.add_argument("--device", default=None)
    parser.add_argument("--no-figures", action="store_true")
    args = parser.parse_args(argv)

    report: dict = run_evaluation(
        load_config(args.config),
        checkpoint=args.checkpoint,
        split=args.split,
        device=args.device,
        make_figures=not args.no_figures,
    )
    print(json.dumps({"metrics": {k: v for k, v in report["metrics"].items()
                                  if k not in {"per_class", "confusion_matrix"}},
                      "calibration": report["calibration"]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
