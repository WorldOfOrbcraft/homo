export function politicalParameters(url){
 const raw=url.searchParams.get('bp'),parts=url.searchParams.get('bbox')?.split(','),box=parts?.map(Number)
 const bp=Number(raw)
 if(raw===null||!raw.trim()||!Number.isSafeInteger(bp)||bp < -10000||bp > 7000000)throw new Error('Invalid BP year')
 if(!box||!parts||parts.some(v=>!v.trim())||box.length!==4||box.some(v=>!Number.isFinite(v))||box[0]<-180||box[2]>180||box[1]<-90||box[3]>90||box[0]>=box[2]||box[1]>=box[3])throw new Error('Invalid bbox')
 return {bp,bbox:box}
}
