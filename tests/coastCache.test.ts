import{test}from'node:test'
import assert from'node:assert/strict'
import{coastlineChunks,prefetchCoast}from'../src/geography/coastlines'
test('modern coast index, foreground and adjacent prefetch share dataset update identity',async()=>{
 const original=globalThis.fetch,requests:string[]=[]
 globalThis.fetch=async input=>{const url=String(input);requests.push(url);return Response.json(url.includes('/index')?{files:['36-18.json.gz','37-18.json.gz']}:{type:'MultiLineString',coordinates:[[[0,0],[1,1]]]})}
 try{const source={id:'cache-fixture',name:'',summary:'',updatedAt:'one',data:{type:'gshhg',tileBaseUrl:'/cache-test/tiles',tileIndexUrl:'/cache-test/index'}},signal=new AbortController().signal,bounds:[number,number,number,number]=[0,0,.1,.1]
  await coastlineChunks(source,bounds,5,signal);await prefetchCoast(source,bounds,5,signal)
  source.updatedAt='two';await coastlineChunks(source,bounds,5,signal);await prefetchCoast(source,bounds,5,signal)
  for(const revision of['one','two'])for(const file of['index','tiles/36-18.json.gz','tiles/37-18.json.gz'])assert.ok(requests.includes('/cache-test/'+file+'?revision='+revision))
 }finally{globalThis.fetch=original}
})
