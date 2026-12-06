// GeoJSON exterior rings are counterclockwise; D3's spherical convention is clockwise.
// Orbcraft unwraps adjacent longitudes before the planar winding test and refuses rings that encircle a pole.
export {ringWinding,rewindForD3 as forD3} from '@dajiaohuang/orbcraft'
