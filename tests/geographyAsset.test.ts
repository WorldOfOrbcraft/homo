import{test}from'node:test'
import assert from'node:assert/strict'
import{geographyAsset,revisionUrl}from'../shared/geographyAsset'
test('layer updates change asset identity without changing paths or time samples',()=>{
 assert.equal(geographyAsset('/coasts/','21000.json.gz'),'/coasts/21000.json.gz')
 const before=geographyAsset('/coasts','21000.json.gz','old'),after=geographyAsset('/coasts','21000.json.gz','new')
 assert.notEqual(before,after);assert.equal(before.split('?')[0],after.split('?')[0])
 assert.ok(geographyAsset('/coasts','21000.json.gz','2026-11-10 10:00').endsWith('revision=2026-11-10%2010%3A00'))
 assert.equal(revisionUrl('/coast/index.json?format=packed','two'),'/coast/index.json?format=packed&revision=two')
})
