import{test}from'node:test'
import assert from'node:assert/strict'
import{adjacentCoastTiles,coastTileNames}from'../shared/coastTiles'
test('adjacent prefetch wraps the seam, excludes current tiles and stays bounded',()=>{
 const all=new Set(Array.from({length:72},(_,x)=>Array.from({length:36},(_,y)=>`${x}-${y}.json.gz`)).flat()),bounds:[number,number,number,number]=[179,60,181,63],current=coastTileNames(bounds),next=adjacentCoastTiles(bounds,all)
 assert.ok(current.has('71-30.json.gz'));assert.ok(current.has('0-30.json.gz'));assert.ok(next.length>0&&next.length<=12);assert.ok(next.every(n=>all.has(n)&&!current.has(n)))
 assert.deepEqual(adjacentCoastTiles(bounds,new Set()),[])
})
