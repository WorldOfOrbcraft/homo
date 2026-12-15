# Library needs

## 0.20.0 (2026-12-12)
- 0.15.7 → 0.20.0 grows the basemap lazy chunk by ~1.4 KB raw (drawRegions `polar`/`seams` code the site does not use); a way to drop unused region-painter options from the bundle would help.
- No site code was superseded by 0.16–0.20 APIs: the map uses `mountMapView` + `drawRegions` directly, with no sitekit, encoded topology or label workarounds.

## 0.23.0 (2026-12-15)
- Adopted: `detailPixels` gets the planet radius (`radiusM: EARTH_RADIUS_M`); `centralAngle`/`RAD` for the guides' horizon test; `median` of `./perf/steps` in scripts/perf/measure.mjs.
- Resolved in 0.24.0 (see below): `hillshadeShade`/`hillshadeFactor` were not exported from `./terrain`, so `dem.worker.ts` keeps its own slope shading and linear ramp; with them public (and a palette for the 0–4500 m ramp) it could use the library's.

## 0.24.0 (2026-12-15)
- Resolved: `dem.worker.ts` shades with the library's grid hillshade (`resolveHillshadeGrid` + `hillshadeGridInto`, `registration: 'cell'`, `radiusM: EARTH_RADIUS_M`) and colours with `defineElevationPalette` + `writeShadedElevationColor`; `METRES_PER_DEGREE` is gone from `shared/earth.ts`.
- New: `shadeElevationGrid`/`hillshadeGrid` always bundle the WASM kernel (about 43 KB inline), even with `backend: 'ts'`; a worker under a size budget has to assemble the TypeScript path from `hillshadeGridInto` and the palette functions. A WASM-free entry (or a lazily fetched kernel) for `shadeElevationGrid` would let the site call it directly.
- New: library growth 0.16–0.23 took the entry from 161.8 to 168.4 KB and the first screen from 120.0 to 123.6 KB brotli with no site change; release notes listing per-entry growth for `.`, `./view`, `./overlays` would let the site budget each upgrade.
- Not adopted this round (left for a later one): `mountCameraView` + `./view/interact` gestures, `./labels` for place and graticule labels, `PlacementBadge`/`VerificationMark` render mapping (each needs the fixture server and the 12 fixed-view screenshots); the 65°N insolation curve needs an orbital-parameter series with a citable source registered first, which needs the database.
