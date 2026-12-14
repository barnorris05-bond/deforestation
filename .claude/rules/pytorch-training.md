# PyTorch training rules

- Phase 1: `freeze_backbone()` + `set_backbone_bn_eval()` after `model.train()`.
  Frozen BatchNorm statistics must not drift.
- Phase 2: `unfreeze_all()` then `get_differential_param_groups()`
  (`1e-5` early / `1e-4` late / `3e-4` head). BatchNorm and bias parameters get
  `weight_decay = 0`.
- Loss: `CrossEntropyLoss(label_smoothing=0.1)`; do not silently change epsilon.
- AMP only on CUDA (`make_scaler`). CPU runs must stay float32.
- Gradient clipping at norm 1.0 before every optimizer step.
- Model selection uses validation macro-F1; early stopping watches validation loss.
- Checkpoints contain `model_state_dict`, `epoch`, `best_macro_f1`, `val_metrics`, `config`.
- Load checkpoints with `weights_only=False` only for files this repo produced.
- The test split is evaluated once, after the model is locked.
