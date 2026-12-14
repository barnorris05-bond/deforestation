---
name: gfw-gap-analysis
description: Compute the four-quadrant GFW gap taxonomy, McNemar test, bootstrap CI, Moran's I and transition matrix from tile predictions.
---

# GFW four-quadrant gap analysis

Use this skill for `src/analysis/`, `src/geospatial/inference.py` and the manuscript
gap tables.

## Procedure

1. Tile predictions must contain `dl_deforestation`, `gwf_deforestation`,
   `class_T2`, `area_hectares`, `row`, `col` (see `src/geospatial/inference.py`).
2. Run `run_gap_analysis(tiles, cfg)` to get quadrants Q1-Q4, IoU, Dice, ODR, CDR,
   McNemar chi-square/p, bootstrap area CI, and Moran's I of the disagreement map.
3. Validate the statistics against the reference implementations in
   `tests/test_statistics.py` (scipy chi2, esda Moran).
4. Write the LaTeX table from `outputs/tables/gap_table.tex`; never type numbers by hand.

## Interpretation guardrails

- Q2 (GFW only) is an omission gap; Q3 (model only) is a commission / early-detection gap.
- Never call Q3 "false positives" without inspecting the satellite chips: small-scale
  clearing and logging roads are legitimate detections below GFW's threshold.
- Moran's I > 0 with a small permutation p-value proves discrepancies are spatially
  structured, not random noise. Report both I and p.
