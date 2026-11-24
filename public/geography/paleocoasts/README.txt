De Groeve et al. (2022), Shelf sea extent rasters (SLW140 2021)
Dataset: https://doi.org/10.21942/uva.20029220.v1
Paper: https://doi.org/10.1111/geb.13573
License: Creative Commons Attribution 4.0 International
https://creativecommons.org/licenses/by/4.0/
Original public file: https://ndownloader.figshare.com/files/35772398
SLW_mosaic.zip size 96911485 bytes; publisher MD5 344b4927f84a2a21d4b76d0845be777d
Downloaded and checksum verified 2026-11-07.

Attribution: Johannes De Groeve and coauthors, Global raster dataset on
historical coastline positions and shelf sea extents since the Last Glacial
Maximum, Global Ecology and Biogeography (2022).

These files are derived model land/water boundaries, not survey shorelines.
53 source TIFFs SLW000.tif ... SLW260.tif, 0 to 26000 years BP in 500-year steps.
Source combines GEBCO2021 and spatial relative sea-level modelling using
SELEN4 / ICE-5G (VM2) / DEMSRE3a. Modern WGS84 coordinate frame, no plate rotation.
Original raster: 10797 x 5400; bounds [-180,-90,179.9,90]; 120 arcseconds
(0.0333333 degree, about 3.7 km at equator). Eastern 0.1 degree gap is retained.

Important encoding: actual source raster and Figshare metadata use 0=land,
1=shelf sea, NoData=deep sea below -140m. The paper's reversed class description
was not used. Present raster checked against London, Sahara, Australia (0),
Sunda shelf (1), Atlantic deep water (NoData). At 21ka Sunda sample is land (0).

Transformation: trace adjacent categorical cells where land (0) meets water
(1 or declared deep-water NoData). No lines are generated on outer coverage
edges. Trace open paths separately at diagonal junctions; remove exactly
collinear grid vertices. Coordinates rounded to 7 decimals. No smoothing,
resampling, plate reconstruction, inferred missing data or forced sea-level
offset. Output GeoJSON MultiLineString, gzipped; filenames are BP years.
Screen-space display simplification runs separately in a worker at 0.45px.

Limitations: model grid and spatial sea-level model constrain accuracy;
not site-scale precision, not a palaeo-DEM or ice-cover map. Local tectonics,
sedimentation, erosion and lake/marine connectivity may not be resolved.
Modern GSHHG coastlines and terrain remain a separately labelled reference.
Nearest 500-year snapshot is displayed explicitly; no temporal interpolation
or extrapolation outside 26000-0 BP. Curve selection does not change this model.
