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

## 0.25.0 (2026-12-15)
- Closed (budgets): the per-entry growth request above and the WASM-free `shadeElevationGrid` request were asked to fit size budgets; `scripts/perf/check.mjs` now only prints the sizes, so both are closed.
- Resolved: `mountCameraView` + `./view/interact` (`stateCameras`, `dragPan`, `pinchZoom`, `wheelZoom`, `keyboardNav`, `doubleTapZoom`, controller inertia) drive `AtlasMap.tsx`; `groupMapPoints` `members` name a cluster's entries in its hover label.
- Resolved: `./labels` `createMapLabels` (point requests with markers, `keepOut`, `drawMapLabel`) lays out the names of imported points in `src/tools/guides.ts`.
- Not adopted: `PlacementBadge`/`VerificationMark` — the database's places carry no precision or checking field, and mapping one in the render layer would invent it. `rotateGesture` — the URL view (`fromLegacyView`) has no bearing. `runSmoke({serve, baseline})` — `scripts/perf/check.mjs` no longer takes fixed views; the 12 fixed views live outside the repository. The 65°N insolation curve still needs a citable orbital series registered in the database first.
- New: `fromLegacyView`/`toLegacyView` with an optional bearing (`center`, `zoom`, `bearing`) would let a site that keeps the legacy URL view offer `rotateGesture`.

## 0.26.0 (2026-12-15)
- Resolved on the site's side: rotation. `rotateGesture` (two fingers that twist, Alt + drag, Shift + ←/→, Shift + ↑ north up) turns the map; the site's view carries `bearing` itself (`toCamera`/`toView` in shared/map.ts wrap `fromLegacyView`/`toLegacyView`), the map's camera models are `rotatingCameras(mapCameras(kind))` passed to `stateCameras` as `cameras`, the workers' and tile requests' projections are the same turned ones, the terrain shader turns each pixel back before inverting, and the URL keeps `bearing` while the map is turned.
- Still open, library: `fromLegacyView`/`toLegacyView` with an optional bearing (0.26 left it out of the view line); the site's wrappers go when they have it.
- Not done, database: the 65°N insolation curve needs a citable orbital series registered as a `dataset` entity first, and the site neither connects to nor writes the database this round.
- Not done, would invent data: `PlacementBadge`/`VerificationMark` (the database's places carry no precision or checking field).
- Still open, library: entry growth notes per release (0.26 lists them as not a library decision).


## 0.27.0 (2026-12-15)
- Resolved: bearing in the legacy adapters. `fromLegacyView`/`toLegacyView` carry it and `updateLegacyView` keeps it through `normalizeCamera`; the site's `toCamera`/`toView` wrappers in shared/map.ts are gone.
- Adopted: `styles/tokens.css`, `base.css`, `components.css`, `ui.css` and the `dark-scientific` preset (the site's colours as `--oc-*` overrides, forced dark); `./themes` (`mergeTheme(themeFor('darkScientific', 'dark'), …)` in src/mapTheme.ts for the basemap, the bubbles and the tools' labels), `drawScaleBar`, `labelStyle`; `react/map-ui` `ZoomControls`, `MapButton`, `ProjectionSelect`, `Legend`; `react/ui` `StateMessage`.
- Not adopted: `react/shell` (`SiteShell`, `LanguageToggle`, the router): the site has one page, one language and a header of panel toggles. `LayerToggles`: the layers panel mixes check boxes with a scenario menu and source notes. `FullscreenButton`: the site has no full-screen control.
- Still open, library: `TimeAxis` with playback, zoom and ICS bands (the style inventory's item 7) is not in 0.27, so src/Timeline.tsx stays.
- Not done, database: the 65°N insolation curve (needs a citable orbital series registered first; the site neither connects to nor writes the database this round).
- Not done, would invent data: `PlacementBadge`/`VerificationMark` (the database's places carry no precision or checking field).

## 0.47.0 (2026-12-20, timeline, map and phone round)
- Adopted: `timeToUnit`, `unitToTime`, `zoomWindow`, `panWindow` (`./content`) behind shared/time.ts, the site cleanup B9 of the 0.35 notes. The page's log scale runs symmetrically through 0 BP, which Orbcraft's log mapping (measured from the window's younger edge) does not offer, so the page maps ages to its own axis value and hands Orbcraft the linear mapping of that axis. Positions are bit-identical to the old ones and ages agree within rounding (tests/time.test.ts, 2,000 random windows per scale); zooming keeps the old windows within 10⁻⁹ of the line.
- Adopted: `visibleChronoBands` for the timeline's band rows: on a wide screen the finest legible rank and the one above it (epochs over stages), which zooming refines; on a phone the finest legible rank alone. The scales are indexed once on the page's axis, so the bands sit exactly where `timePosition` puts their ages on either scale (tests/timeline-view.test.ts).
- Adopted: `loadEpochKernel({compile: true})` (0.45, with the 0.47 optimising run) in src/workers/paleoTerrain.worker.ts on its first request, overlapped with the grid downloads. `bun scripts/perf/paleo-kernel.ts --runs 7` (a new Bun process per run, synthetic grids, same checksum either way): first paint 1441 × 721 65.9 → 48.3 ms, 361 × 181 11.4 → 7.5 ms; the warm-up itself 8.5–9.7 ms.
- Site side: wheel and two-finger pinch zoom about the pointer or fingers, Shift + wheel and Shift + arrows pan, + and − keys, a density strip of dated places, collision-free tick labels, a toolbar swipe that folds the timeline on a phone, and the map bars (coast, political year, archive notice) in one column on a phone and beside the open catalogue on a wide screen. `bun run check:timeline:browser` (43 checks) against the fixture server.
- Not adopted: `TimeAxis` (`./react/content`). Its drag pans the window and a click sets the cursor, while the page's drag scrubs the age; its log mapping is not the page's; and it has no pinch. A `TimeAxis` with a scrub mode, a pinch and a mapping function (age → axis value) would let src/Timeline.tsx go.
- Not adopted: `inverseShader` (`./gpu`, the 0.35 cleanup B11) for src/geography/TerrainRenderer.ts. It needs a GPU pixel comparison of the seven projections and the bearing turn, which this round did not run.
- New, library: `preloadKernels` runs its loaders after the page's first paint (`runAfterFirstPaint`); a worker that paints with a kernel calls the loader itself on its first request, as this one does. A line on workers in guides/gpu.md#preload-kernels would help.
- Size: the first screen is 153.4 → 155.7 KB brotli (`scripts/perf/check.mjs`), mostly `visibleChronoBands` and the content time helpers in the react chunk.
