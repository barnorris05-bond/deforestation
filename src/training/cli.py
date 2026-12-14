"""Training CLI: ``python -m src.training.cli --config configs/experiment_config.yaml``."""

from __future__ import annotations

import argparse

from src.config import load_config
from src.training.train import run_training


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Two-phase ResNet50 training on EuroSAT")
    parser.add_argument("--config", default=None)
    parser.add_argument("--device", default=None, help="cpu | cuda | cuda:0")
    parser.add_argument("--phase1-epochs", type=int, default=None)
    parser.add_argument("--phase2-epochs", type=int, default=None)
    parser.add_argument("--checkpoint-dir", default=None)
    parser.add_argument("--no-pretrained", action="store_true", help="Skip ImageNet weight download")
    args = parser.parse_args(argv)

    cfg = load_config(args.config)
    result = run_training(
        cfg,
        device=args.device,
        phase1_epochs=args.phase1_epochs,
        phase2_epochs=args.phase2_epochs,
        pretrained=False if args.no_pretrained else None,
        checkpoint_dir=args.checkpoint_dir,
    )
    print(f"Best macro-F1: {result['best_macro_f1']:.4f} -> {result['checkpoint']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
