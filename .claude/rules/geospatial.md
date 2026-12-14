# Geospatial rules

- CRS: export and analyse Rondonia in `EPSG:32720` (WGS 84 / UTM zone 20S) at 10 m.
  A CRS change requires re-checking the transform, not just the array.
- T1 and T2 must be co-registered: same shape, same transform, same CRS. Assert before
  inference; never rely on `imshow` to reveal a shift.
- Hansen (`30 m`, `treecover2000` + `lossyear`) is reprojected onto the Sentinel grid with
  nearest-neighbour resampling. Never bilinear-resample class codes.
- `lossyear` is encoded 1..24 = 2001..2024, 0 = no loss. The window is
  `year_t1 < lossyear <= year_t2`, applied only where `treecover2000 >= 30`.
- Percentile stretch: 2nd-98th percentile per band, zeros are nodata and stay zero.
  T2 is matched onto T1 percentiles before classification.
- Cloud masking: mask SCL 1, 2, 3, 8, 9, 10, 11 and `cloud_probability >= 20`.
- A tile is 64 px = 640 m = 40.96 ha. Report areas in hectares, not pixels.
