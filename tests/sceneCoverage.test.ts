import{test}from'node:test'
import assert from'node:assert/strict'
import type{Entity}from'../shared/model'
import{sceneCoverage}from'../shared/sceneCoverage'
test('scene coverage separates records, dated locations and undated reference places',()=>{
 const e={kind:'language',older:10000,younger:0,places:[{dated:true,older:8000,younger:5000},{dated:false,older:null,younger:null}]} as Entity
 assert.deepEqual(sceneCoverage([e],['language'],6000),{records:1,datedPlaces:1,undatedPlaces:1})
 assert.deepEqual(sceneCoverage([e],['language'],9000),{records:1,datedPlaces:0,undatedPlaces:1})
 assert.deepEqual(sceneCoverage([e],['language'],11000),{records:0,datedPlaces:0,undatedPlaces:0})
})
