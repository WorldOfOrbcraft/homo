import test from'node:test'
import assert from'node:assert/strict'
import{CogClient}from'../src/geography/CogClient'
test('large COG ranges are split below serverless limits and reassembled without gaps',async()=>{
 const original=globalThis.fetch,requests:{start:number;end:number}[]=[],total=3_000_000
 globalThis.fetch=async(_input,options)=>{
  const range=new Headers(options?.headers).get('range')!,match=/bytes=(\d+)-(\d+)/.exec(range)!,start=Number(match[1]),end=Number(match[2]);requests.push({start,end})
  const bytes=new Uint8Array(end-start+1);for(let i=0;i<bytes.length;i++)bytes[i]=(start+i)%251
  return new Response(bytes,{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${total}`}})
 }
 try{
  const response=await new CogClient('http://example.test/tile').request({headers:{Range:'bytes=500-2250499'}}),bytes=new Uint8Array(await response.getData())
  assert.equal(requests.length,3);assert.ok(requests.every(r=>r.end-r.start+1<=1_000_000));assert.equal(bytes.length,2_250_000)
  for(const i of[0,999999,1000000,2000000,bytes.length-1])assert.equal(bytes[i],(i+500)%251)
  assert.equal(response.getHeader('content-range'),'bytes 500-2250499/3000000')
 }finally{globalThis.fetch=original}
})
