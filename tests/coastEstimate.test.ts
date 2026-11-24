import{test}from'node:test'
import assert from'node:assert/strict'
import{geoArea,geoContains}from'd3-geo'
import{connectedOcean,waterLevelBand}from'../shared/coastEstimate'
import{coastEpoch}from'../shared/coastEpoch'
test('estimated ocean preserves disconnected low basins and changes only when a saddle floods',()=>{
 const grid=[-10,5,-10,-10,5,-10,-10,5,-10]
 const low=connectedOcean(grid,3,3,0,[0]);assert.equal(low.cells,3);assert.equal(low.ocean[2],0)
 const high=connectedOcean(grid,3,3,5,[0]);assert.equal(high.cells,9)
 const band=waterLevelBand(low.ocean,high.ocean,3,3,[0,0,3,3])
 assert.ok(geoArea(band)<.01);assert.equal(geoContains(band,[2.5,1.5]),true);assert.equal(geoContains(band,[.5,1.5]),false)
 assert.throws(()=>connectedOcean([NaN],1,1,0,[0]),/Unknown/)
 assert.throws(()=>connectedOcean(grid,3,3,0,[1]),/seed/)
 assert.throws(()=>waterLevelBand(high.ocean,low.ocean,3,3,[0,0,3,3]),/nested/)
})
test('estimated coast epochs are explicit samples and cannot extend source coverage',()=>{
 const source={id:'example',name:'Example',summary:'',data:{type:'paleo-coastlines',older_bp:60000,younger_bp:30000,epochs_bp:[30000,40000,50000,60000]}}
 assert.equal(coastEpoch(source,49000),50000);assert.equal(coastEpoch(source,60001),null);assert.equal(coastEpoch(source,29999),null)
 assert.equal(coastEpoch({...source,data:{...source.data,epochs_bp:[]}},45000),null)
})
