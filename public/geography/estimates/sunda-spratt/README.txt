Homo exploratory Sunda shelf baseline scenario, generated 2026-11-07.
Not an observed, calibrated, or independently validated palaeoshoreline.

Numeric terrain: NOAA/NCEI ETOPO2022 15 arc-second elevation, sampled every
fourth row/column (60 arcsecond spacing, about 1.85km at equator), NOT an
averaged or native60s product. Modern WGS84 coordinates. EGM2008 height.
Data DOI https://doi.org/10.25921/fd45-gt74
ERDDAP https://coastwatch.pfeg.noaa.gov/erddap/info/ETOPO_2022_v1_15s/index.html
Subset requested lon102..110, lat0..8, resulting in481x481 cell centres.
Bounding cell edges are slightly outside requested interval; no gap filling.
NOAA permits free use and redistribution; source may contain inaccuracies.

Sea-level input: Spratt & Lisiecki(2016) NOAA longPC1 global reconstruction,
DOI https://doi.org/10.25921/rd66-5820
Paper https://doi.org/10.5194/cp-12-1079-2016
Exact samples30,40,50,60ka. Mean and lower/upper source95% water-level
bounds used as separate horizontal-water scenarios; source zero not shifted.
EGM2008 is approximated as modern mean sea level. Local datum offsets,
GIA, tectonics, sedimentation and erosion remain uncorrected and unquantified.
SOURCE95% bounds DO NOT imply95% total confidence in local shoreline.

Processing: three four-neighbour marine floods per epoch seeded at a specified
eastern deep-water cell near110E,7.265N. Submerged disconnected depressions
remain nonmarine. Regional boundaries can exclude connections outside crop.
Central shoreline traces marine/nonmarine grid interfaces, no outer crop
closures. Water-level sensitivity band is high-water marine cells minus
low-water marine cells, encoded as clockwise row-run polygons for d3 rendering.
Coordinates rounded to8decimals; this precision is not physical accuracy.
No time interpolation. Published irregular epochs are selected nearest only
within30..60ka; no extrapolation. Display simplification of central line only.

Files: {bp}.json.gz central MultiLineString; {bp}.band.json.gz sensitivity
MultiPolygon. Orange fill is sensitivity to source global water levels only,
NOT certain sea/land classification, not a calibrated local confidence band.
The baseline is distinct from DeGroeve2022 published spatialRSL shorelines.
