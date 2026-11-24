# Global paleo-terrain

Current estimate method: 80–130 ka now retains the last published 80 ka surface
and ice, subtracting only the global water-level difference from 80 ka. This
joins the published endpoint continuously. Retained ice and deformation are
explicit extrapolation assumptions, not reconstructed older conditions. The
0 BP fallback described below is superseded for this older interval.

The main map reads the `geography-paleomist-terrain` dataset dynamically from the
existing entities table. Its `updated_at` identifies asset requests. There is no
frontend catalogue snapshot or new write API.

PaleoMIST supplies 33 published model epochs, 0–80 ka BP at 2,500-year spacing.
The original 1° grid is used at overview zoom; 0.25° at zoom 3.5 and above. Both
are the author's grids, not newly claimed precision. Adjacent epochs interpolate
the numeric surface and grounded-ice thickness in a worker. Land/water/ice
colouring is recomputed after interpolation. Modern coordinates are retained.

`paleo_topography` already accounts for ice thickness, sea-level change and
deformation. Do not subtract another RSL/GIA field. The default uses the minimal
North American MIS 3 scenario, not the separate `a1` maximal scenario. The April
2021 archive includes corrected Antarctic and Alaskan geographical grids.

For 80–130 ka, the display uses the model's 0 BP surface and ice as a reference,
subtracting the original Spratt longPC1 global water level (interpolated between
1,000-year samples). This is labelled a baseline estimate. It does not reconstruct
older ice sheets, local GIA, sedimentation, erosion or tectonics. The 80 ka switch
is not interpolated across models. Ages beyond 130 ka show labelled modern terrain.

Seven fixed open-ocean seeds, four-neighbour connectivity and longitude wrapping
classify negative, ice-free cells. Isolated negative depressions are grey and
unresolved, not declared ocean or dry land. This display classification is not a
calibrated paleo-hydrology reconstruction. Ice is pale, ocean blue and exposed
terrain elevation-coloured. Golden coastlines retain their independent RSL model;
they can differ from the terrain model. Grey GSHHG lines remain modern reference.

The downloaded archive is local and ignored: `.local/paleoterrain/raw/paleomist.zip`
(3,706,381,549 bytes). All 2,359 ZIP entries passed CRC. Original NetCDFs are under
`.local/paleoterrain/extracted`; conversion and checksums are recorded in
`.local/paleoterrain/receipt.json`. Published assets contain north-first Float32 LE
surface followed by grounded ice, retaining original nodes and duplicate dateline
endpoints. The worker averages four nodes into each output cell centre. Only the
two required epochs are requested; its decoded cache holds at most four grids.

## Fine terrain fusion

At zoom 10 and above, for views within 3° in each axis, positive modern land
relief is refined from the existing Copernicus GLO-30 catalogue, with GLO-90
fallback. The target samples at 1 arc-second, capped at 1536×1536, then applies
the same historical model changes. Modern model ice-covered cells retain ETOPO
bed elevation rather than substituting modern ice-surface DSM. Ocean bathymetry
keeps ETOPO resolution. Copernicus is modern DSM (including vegetation/buildings),
not an independently reconstructed ancient bare-earth surface. The displayed
status distinguishes 30/90 metre land sources from 15-arc-second bathymetry.

At zoom 5 and above, bounded numeric ETOPO reads refine the visible region. Large
regions use the 60-arc-second global bed grid; views no larger than 8° in either
axis use 15-arc-second tiles. The output is capped at 1024×1024 pixels and never
claims finer source resolution. Official bed tiles are used where provided
(the 62-file directory is held in dataset metadata), surface tiles elsewhere.

The formula is `modern bed + (model bed at age - model bed at 0 BP) + model ice
at age`. Here model bed is `paleo_topography - ice_thickness`. Only the older
baseline scenario adds its global water offset. This preserves fine relief
without double-counting sea level, GIA or ice. It remains an estimate: model
changes are still 0.25° / 2,500 years; local datum calibration and historical
erosion/sedimentation are absent. ETOPO uses EGM2008, while the source model
baseline uses RTOPO-2; relative change is an approximate reconciliation.

Regional water classification enters through negative, ice-free boundary cells
which the global model classifies as connected ocean. It then floods the fine
grid with four-neighbour connectivity. This can miss a narrow connection absent
from the coarse boundary prior; isolated negative cells remain unresolved grey.
Hillshade uses local grid spacing in metres and latitude-dependent longitude
scale. New numeric reads run in the worker; cancellation and bounded caches
reuse modern relief when only the year changes. Existing pixels stay visible
while the next detail request loads.

## References

- Gowan (2019, updated 2021-04-19), PANGAEA.905800, CC BY 4.0:
  https://doi.pangaea.de/10.1594/PANGAEA.905800
- Gowan et al. (2021), Nature Communications 12,1199:
  https://doi.org/10.1038/s41467-021-21469-w
- Spratt & Lisiecki (2016), Climate of the Past 12,1079–1092:
  https://doi.org/10.5194/cp-12-1079-2016
- NOAA/WDS longPC1 data: https://doi.org/10.25921/rd66-5820
- NOAA ETOPO 2022: https://doi.org/10.25921/fd45-gt74

ICE-6G and GLAC official PMIP sharebox links were verified in the source pages,
but the download host did not resolve on 2026-11-11. Toronto's ICE-6G author host
also failed DNS. Those numeric files are not downloaded or integrated and must
not be counted as current coverage. The published GLAC 122–140 ka listing is not
proof of obtained data. Actual downloaded global paleo-terrain coverage is 0–80 ka.
