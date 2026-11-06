import test from'node:test'
import assert from'node:assert/strict'
import{createServer}from'node:http'
import{serveDem}from'../server/geography.mjs'
test('abandoned map byte requests cancel the upstream download instead of retrying it',async()=>{
 const original=globalThis.fetch;let started:()=>void=()=>{},cancelled:()=>void=()=>{},requests=0
 const upstreamStarted=new Promise<void>(resolve=>{started=resolve}),upstreamCancelled=new Promise<void>(resolve=>{cancelled=resolve})
 globalThis.fetch=async(_url,options)=>{requests++;started();return await new Promise<Response>((_resolve,reject)=>{options!.signal!.addEventListener('abort',()=>{cancelled();reject(new DOMException('Aborted','AbortError'))},{once:true})})}
 const server=createServer((req,res)=>{void serveDem(new URL(req.url!,'http://localhost'),req,res)})
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();assert.ok(address&&typeof address!=='string');const controller=new AbortController()
 try{const response=original(`http://127.0.0.1:${address.port}/api/dem?lat=38&lon=45&resolution=90`,{headers:{Range:'bytes=0-999'},signal:controller.signal});await upstreamStarted;controller.abort();await assert.rejects(response,/abort/i);await upstreamCancelled;assert.equal(requests,1)}finally{globalThis.fetch=original;await new Promise<void>(resolve=>server.close(()=>resolve()))}
})
