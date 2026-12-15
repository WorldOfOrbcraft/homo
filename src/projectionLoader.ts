// Registers one of the site's extended projections (shared/map.ts) from a chunk of its own, once, on the page's thread:
// Orbcraft's /projections/<id> entry carries that projection alone (its definition and frame), so choosing Mollweide
// loads Mollweide and nothing of the other catalogue maps. Workers do not import this: a dynamic import in a classic
// worker bundle would be inlined into it.
import {projectionChoices,projectionReady,type ExtendedProjectionId,type ProjectionId} from '../shared/map'
import type {ProjectionOption} from '@dajiaohuang/orbcraft/react/map-ui'
import type {ProjectionGroup} from '@dajiaohuang/orbcraft/projections/catalog'

const entries:Record<ExtendedProjectionId,()=>Promise<{register():void}>>={
  'mollweide':()=>import('@dajiaohuang/orbcraft/projections/mollweide'),
  'azimuthal-equal-area':()=>import('@dajiaohuang/orbcraft/projections/azimuthal-equal-area'),
  'azimuthal-equidistant':()=>import('@dajiaohuang/orbcraft/projections/azimuthal-equidistant'),
}
const loading=new Map<ProjectionId,Promise<void>>()
/** Resolves once createProjection takes the id; at once for the core ones. */
export function loadProjection(id:ProjectionId):Promise<void>{
  if(projectionReady(id))return Promise.resolve()
  let pending=loading.get(id)
  if(!pending){
    pending=entries[id as ExtendedProjectionId]().then(module=>module.register(),error=>{loading.delete(id);throw error})
    loading.set(id,pending)
  }
  return pending
}

// The settings panel's picker (Orbcraft's ProjectionSelect): the site's choices with its own words, in the catalogue's
// groups named as the site names them, each loading its module (above) when chosen.
const groupIds:Record<string,ProjectionGroup>={'等积（面积比例正确）':'equal-area','折中':'compromise','等角':'conformal','方位（以视图中心为心）':'azimuthal'}
export const projectionOptions:(ProjectionOption&{id:ProjectionId})[]=projectionChoices.flatMap(group=>group.options.map(option=>({
  id:option.id,name:{en:option.label,zh:option.label},group:groupIds[group.group],load:()=>loadProjection(option.id),
})))
export const projectionGroupNames:Partial<Record<ProjectionGroup,string>>=Object.fromEntries(projectionChoices.map(group=>[groupIds[group.group],group.group]))
