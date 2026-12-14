"""TDD gate: Earth Engine export plan is valid before any cloud call."""

from __future__ import annotations

import pytest

from src.config import load_config
from src.geospatial.gee import build_export_plan, season_window, validate_aoi


def test_plan_has_three_tasks():
    plan = build_export_plan(load_config())
    kinds = [task["kind"] for task in plan["tasks"]]
    assert kinds == ["sentinel2_composite", "sentinel2_composite", "hansen_gfw"]
    assert plan["drive_folder"] == "Deforestation_ML_Research"


def test_plan_uses_aligned_dry_season_windows():
    plan = build_export_plan(load_config())
    t1, t2 = plan["tasks"][0], plan["tasks"][1]
    assert (t1["start_date"], t1["end_date"]) == ("2017-07-01", "2017-09-30")
    assert (t2["start_date"], t2["end_date"]) == ("2024-07-01", "2024-09-30")


def test_plan_pixel_and_patch_geometry():
    plan = build_export_plan(load_config())
    t1 = plan["tasks"][0]
    assert t1["scale_m"] == 10.0
    assert t1["crs"] == "EPSG:32720"
    assert t1["bands"] == ["B4", "B3", "B2"]
    assert plan["patch_m"] == pytest.approx(640.0)
    assert plan["tasks"][2]["scale_m"] == 30.0


def test_plan_aoi_is_validated():
    plan = build_export_plan(load_config())
    xmin, ymin, xmax, ymax = plan["aoi"]["bbox"]
    assert xmin < xmax and ymin < ymax


def test_season_window_crosses_years():
    start, end = season_window(2017, "12-01", "12-31")
    assert (start, end) == ("2017-12-01", "2017-12-31")
    with pytest.raises(ValueError):
        season_window(2017, "09-30", "07-01")


@pytest.mark.parametrize(
    "bbox",
    [[0, 0, 0, 1], [0, 0, 1], [200, 0, 210, 1], [0, -95, 1, 1], [-63.5, -10.8, -63.5, -9.8]],
)
def test_invalid_aoi_rejected(bbox):
    with pytest.raises(ValueError):
        validate_aoi(bbox)


def test_plan_dry_run_does_not_need_credentials():
    from src.geospatial.gee import export_bi_temporal_study_area

    result = export_bi_temporal_study_area(load_config(), dry_run=True)
    assert len(result["tasks"]) == 3
