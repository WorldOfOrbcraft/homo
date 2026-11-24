import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {calendarToBP,bpToCalendar} from '../shared/calendar.ts'
import {timeAt,timePosition} from '../shared/time.ts'
import {validateEntity} from '../server/entities.mjs'
import {createHandler} from '../server/handler.mjs'
import {forD3} from '../shared/politicalGeometry.ts'
import {geoArea,geoContains,geoPath,geoEquirectangular} from 'd3-geo'
import type {Polygon,MultiPolygon} from 'geojson'

// Entirely synthetic squares, solely for testing; they do not represent historical borders.
const boundary=(boundary_type:string)=>({role:'political-boundary',crs:'EPSG:4326',coordinate_type:'modern',boundary_type,older_bp:1951,younger_bp:-74,description:'Synthetic test fixture',bbox:[0,0,1,1],geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]]]}})
test('calendar crosses BCE/CE without year zero and supports modern negative BP',()=>{
 assert.equal(calendarToBP(1,'BCE'),1950);assert.equal(calendarToBP(1,'CE'),1949);assert.equal(calendarToBP(2024,'CE'),-74)
 assert.deepEqual(bpToCalendar(1950),{year:1,era:'BCE'});assert.deepEqual(bpToCalendar(1949),{year:1,era:'CE'});assert.throws(()=>calendarToBP(0,'CE'))
 const window={older:2000,younger:-100};assert.ok(Math.abs(timeAt(timePosition(-74,'log',window),'log',window)+74)<1e-8)
})
test('political boundary validation requires metadata and correct bounds',()=>{
 const entity={id:'synthetic',name:'Synthetic',kind:'polity',data:{geometries:[boundary('control'),boundary('claim'),boundary('vassal'),boundary('reconstruction')]}}
 assert.equal(validateEntity(entity),entity)
 assert.throws(()=>validateEntity({...entity,data:{geometries:[{...boundary('claim'),bbox:[0,0,2,2]}]}}),/bbox/)
})
test('projection preserves small polygons, holes, overlap and antimeridian crossings',()=>{
 const square:Polygon={type:'Polygon',coordinates:[[[0,0],[4,0],[4,4],[0,4],[0,0]],[[1,1],[1,2],[2,2],[2,1],[1,1]]]}
 const original=JSON.stringify(square),rendered=forD3(square)
 assert.equal(JSON.stringify(square),original);assert.ok(geoArea(rendered)<0.01)
 assert.equal(geoContains(rendered,[.5,.5]),true);assert.equal(geoContains(rendered,[1.5,1.5]),false);assert.equal(geoContains(rendered,[50,50]),false)
 const seam:Polygon={type:'Polygon',coordinates:[[[179,-2],[-179,-2],[-179,2],[179,2],[179,-2]]]}
 const multi:MultiPolygon={type:'MultiPolygon',coordinates:[square.coordinates,seam.coordinates]};const normalized=forD3(multi)
 assert.equal(geoContains(normalized,[179.5,0]),true);assert.equal(geoContains(normalized,[-179.5,0]),true);assert.equal(geoContains(normalized,[0,50]),false)
 const overlap:Polygon={type:'Polygon',coordinates:[[[.25,.25],[.75,.25],[.75,.75],[.25,.75],[.25,.25]]]}
 assert.ok(geoContains(rendered,[.5,.5])&&geoContains(forD3(overlap),[.5,.5]))
 const path=geoPath(geoEquirectangular());assert.ok(path(normalized));const [[x1,y1],[x2,y2]]=path.bounds(forD3(square));assert.ok(x2-x1<20&&y2-y1<20)
 const polar:Polygon={type:'Polygon',coordinates:[[[-135,80],[-45,80],[45,80],[135,80],[-135,80]]]};assert.throws(()=>forD3(polar),/Ambiguous/)
})
test('geometry endpoint validates queries, distinguishes overlapping fixtures, and reports empty coverage',async()=>{
 const features=['control','claim','vassal'].map(boundary_type=>({type:'Feature',geometry:boundary(boundary_type).geometry,properties:{boundaryType:boundary_type}}))
 const server=createServer(createHandler({store:{politicalGeometry:async({bp,bbox}:{bp:number;bbox:number[]})=>bp>=-74&&bp<=1951&&bbox[0]<1&&bbox[2]>0?features:[]}}))
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();assert.ok(address&&typeof address!=='string');const base=`http://127.0.0.1:${address.port}/api/political-geometry`
 try{const result=await(await fetch(base+'?bp=-74&bbox=-1,-1,2,2')).json();assert.deepEqual(result.features.map((f:{properties:{boundaryType:string}})=>f.properties.boundaryType),['control','claim','vassal']);assert.equal(result.coverage,'incomplete');assert.equal((await(await fetch(base+'?bp=-75&bbox=-1,-1,2,2')).json()).features.length,0);assert.equal((await fetch(base+'?bp=1&bbox=2,0,1,1')).status,400);assert.equal((await fetch(base+'?bp=1.2&bbox=0,0,1,1')).status,400)}finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
})
test('political pagination advances by the actual byte-limited page size',async()=>{
 const feature={type:'Feature',geometry:boundary('reconstruction').geometry}
 const server=createServer(createHandler({store:{politicalGeometry:async({offset}:{offset:number})=>offset===0?[feature,feature,null]:[feature]}}))
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
 const address=server.address();assert.ok(address&&typeof address!=='string')
 const url=`http://127.0.0.1:${address.port}/api/political-geometry?bp=1950&bbox=-180,-90,180,90`
 try{
  const first=await(await fetch(url)).json()
  assert.equal(first.features.length,2);assert.equal(first.nextOffset,2)
  const last=await(await fetch(url+'&offset='+first.nextOffset)).json()
  assert.equal(last.features.length,1);assert.equal(last.nextOffset,null)
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
})
