import{BaseClient,BaseResponse}from'geotiff'
class RangeResponse extends BaseResponse{
 private bytes:Uint8Array;private contentRange:string
 constructor(bytes:Uint8Array,contentRange:string){super();this.bytes=bytes;this.contentRange=contentRange}
 get status(){return 206}
 getHeader(name:string){return name.toLowerCase()==='content-range'?this.contentRange:name.toLowerCase()==='content-length'?String(this.bytes.length):undefined}
 async getData(){return this.bytes.buffer as ArrayBuffer}
}
/** Keep every serverless response below its body limit, even for large TIFF blocks. */
export class CogClient extends BaseClient{
 async request(options:RequestInit={}):Promise<BaseResponse>{
  const headers=new Headers(options.headers),match=/^bytes=(\d+)-(\d+)$/.exec(headers.get('range')??'')
  if(!match)throw new Error('COG requests require a byte range')
  const start=Number(match[1]),end=Number(match[2]),limit=1_000_000
  if(end<start||end-start>32_000_000)throw new Error('COG range exceeds reader limit')
  const requests:{start:number;end:number}[]=[];for(let offset=start;offset<=end;offset+=limit)requests.push({start:offset,end:Math.min(end,offset+limit-1)})
  const parts:{bytes:Uint8Array;total:string}[]=new Array(requests.length);let cursor=0
  await Promise.all(Array.from({length:Math.min(3,requests.length)},async()=>{
   while(cursor<requests.length){const index=cursor++,item=requests[index],requestHeaders=new Headers(headers);requestHeaders.set('Range',`bytes=${item.start}-${item.end}`)
    const response=await fetch(this.url,{...options,headers:requestHeaders}),contentRange=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range')??'')
    if(response.status!==206||!contentRange||Number(contentRange[1])!==item.start)throw new Error('Invalid COG range response: '+response.status)
    const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length!==Number(contentRange[2])-item.start+1)throw new Error('Incomplete COG byte range')
    parts[index]={bytes,total:contentRange[3]}
   }
  }))
  const total=parts[0].total,bytes=new Uint8Array(parts.reduce((length,part)=>length+part.bytes.length,0));let offset=0
  for(const part of parts){if(part.total!==total)throw new Error('COG changed during read');bytes.set(part.bytes,offset);offset+=part.bytes.length}
  return new RangeResponse(bytes,`bytes ${start}-${start+bytes.length-1}/${total}`)
 }
}
