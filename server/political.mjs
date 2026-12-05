import {parseBbox,parseOffsetPage} from '@dajiaohuang/orbcraft/server'
export function politicalParameters(url){
 const raw=url.searchParams.get('bp')
 const bp=Number(raw)
 if(raw===null||!raw.trim()||!Number.isSafeInteger(bp)||bp < -10000||bp > 7000000)throw new Error('Invalid BP year')
 // West must stay below east: boundary queries never cross the antimeridian and a zero-width box is empty.
 const box=parseBbox(url.searchParams.get('bbox'),{antimeridian:false,messages:{format:'Invalid bbox',range:'Invalid bbox'}})
 if(box[0]===box[2])throw new Error('Invalid bbox')
 // Pages hold at most 100 boundaries (the store probes 101); the size is fixed, not a query parameter.
 const page=parseOffsetPage(url.searchParams,{limit:100,max:100,limitParam:null,cursorParam:'offset',maximumOffset:100000,invalidCursorMessage:'Invalid boundary offset'})
 return {bp,bbox:box,offset:page.offset,page}
}
