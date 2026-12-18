import {paintEpochCells,terrainCells} from '@dajiaohuang/orbcraft/terrain/epochs'
import {paleoOceanSeeds} from '@dajiaohuang/orbcraft/paleo/atlas'
import {EARTH_RADIUS_M} from './earth'

export {terrainBracket,terrainWaterOffset} from '@dajiaohuang/orbcraft/terrain/epochs'

// The site still supplies its versioned PaleoMIST grids and relative sea-level curve.
// Keep the ice plane mandatory here, including on a frame with no grounded ice.
export function terrainPixels(a:Float32Array,b:Float32Array,mix:number,width:number,height:number,waterOffset=0,
  seeds:readonly (readonly [number,number])[]=paleoOceanSeeds){
  if(a.length!==width*height*2||b.length!==a.length)throw Error('Invalid paleo-terrain grid')
  const grid=terrainCells(a,b,mix,width,height,waterOffset)
  return paintEpochCells(grid,{radiusM:EARTH_RADIUS_M,oceanSeeds:seeds})
}
