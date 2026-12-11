# Library needs

## 0.20.0 (2026-12-12)
- 0.15.7 → 0.20.0 grows the basemap lazy chunk by ~1.4 KB raw (drawRegions `polar`/`seams` code the site does not use); a way to drop unused region-painter options from the bundle would help.
- No site code was superseded by 0.16–0.20 APIs: the map uses `mountMapView` + `drawRegions` directly, with no sitekit, encoded topology or label workarounds.
