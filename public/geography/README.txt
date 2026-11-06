Modern WGS84 geography assets for homo

GEBCO global overview: GEBCO_2026 shaded relief, obtained from the official
GEBCO WMS, layer GEBCO_LATEST. The image is visualization, not a numeric DEM.
https://www.gebco.net/data-products-gridded-bathymetry-data/gebco2026-grid
DOI: 10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa

Coastlines: GSHHG 2.3.7, L1 land/ocean boundaries plus Antarctic L5 ice front.
Original source archive (also the source for these derived geometry files):
https://github.com/GenericMappingTools/gshhg-gmt/releases/download/2.3.7/gshhg-shp-2.3.7.zip
SHA256: 8dbbe7e071e77e9e75f2d639239099ebca8d5c16d6a07df8169729d49f15cf41
9,696,440 source vertices; 904 five-degree loading chunks. Longitude normalized
to [-180,180), coordinates rounded to seven decimal places; lines split at
loading-cell boundaries and 256-point segments. Artificial polygon closing
edges along the dateline and South Pole are omitted. Low-resolution overview
uses the source's low-resolution coastline rather than full-resolution files.
overview.bin.gz is a lossless delta-encoded companion to overview.json.gz:
all seven-decimal source coordinates roundtrip identically. Runtime pixel LOD
is computed in a worker for display only; source geometry is unchanged.
License: LGPL-3.0-or-later; original notices and license texts are in coasts/.
Wessel & Smith (1996), DOI: 10.1029/96JB00104.

Copernicus DEM 2021 public COG release: the text files are tile catalogues,
not raster data. Public GLO-30 has 26,450 tiles; GLO-90 has 26,475 tiles and
fills unavailable public GLO-30 coverage. Runtime requests byte ranges from
the public AWS buckets through a bounded read-only proxy. DSM includes
vegetation/buildings and uses EGM2008; oceans are not bathymetry.
https://registry.opendata.aws/copernicus-dem/

These modern datasets do not reconstruct historical coastlines or terrain.
