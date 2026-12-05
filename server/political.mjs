import {parseBbox} from '@dajiaohuang/orbcraft/server'
export function politicalParameters(url){
 const raw=url.searchParams.get('bp')
 const bp=Number(raw)
 if(raw===null||!raw.trim()||!Number.isSafeInteger(bp)||bp < -10000||bp > 7000000)throw new Error('Invalid BP year')
 // West must stay below east: boundary queries never cross the antimeridian and a zero-width box is empty.
 const box=parseBbox(url.searchParams.get('bbox'),{antimeridian:false,messages:{format:'Invalid bbox',range:'Invalid bbox'}})
 if(box[0]===box[2])throw new Error('Invalid bbox')
 const offset=Number(url.searchParams.get('offset')??0)
 if(!Number.isSafeInteger(offset)||offset<0||offset>100000)throw new Error('Invalid boundary offset')
 return {bp,bbox:box,offset}
}
