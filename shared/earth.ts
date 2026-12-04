// Earth reference values shared by the atlas: EPSG:4326 degrees and metres.
export const EARTH_RADIUS_M=6378137 // WGS84 equatorial radius
export const METRES_PER_DEGREE=Math.PI*EARTH_RADIUS_M/180 // arc length of one degree on that sphere, about 111 319.49 m
export const GLOBAL_BOUNDS:readonly[number,number,number,number]=[-180,-90,180,90] // west, south, east, north
