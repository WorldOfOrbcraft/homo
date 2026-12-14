# Library needs

## 0.20.0 (2026-12-12)
- 0.15.7 → 0.20.0 grows the basemap lazy chunk by ~1.4 KB raw (drawRegions `polar`/`seams` code the site does not use); a way to drop unused region-painter options from the bundle would help.
- No site code was superseded by 0.16–0.20 APIs: the map uses `mountMapView` + `drawRegions` directly, with no sitekit, encoded topology or label workarounds.

## 0.23.0 (2026-12-15)
- Adopted: `detailPixels` gets the planet radius (`radiusM: EARTH_RADIUS_M`); `centralAngle`/`RAD` for the guides' horizon test; `median` of `./perf/steps` in scripts/perf/measure.mjs.
- Still open: `hillshadeShade`/`hillshadeFactor` are not exported from `./terrain`, so `dem.worker.ts` keeps its own slope shading and linear ramp; with them public (and a palette for the 0–4500 m ramp) it could use the library's.
