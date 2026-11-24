import{test}from'node:test'
import assert from'node:assert/strict'
import{coastSource}from'../shared/coastSource'
test('automatic regional source uses the visible location and respects explicit selection',()=>{
 const global={id:'geography-paleo-coasts-de-groeve-2022',name:'Global',summary:'',data:{type:'paleo-coastlines',older_bp:26000,younger_bp:0,time_step_bp:500}}
 const bering={id:'bering',name:'Bering',summary:'',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'regional-coast-v1',bbox:[160,52,210,77]}}
 assert.equal(coastSource([global,bering],'',70000,[65,-175])?.id,'bering')
 assert.equal(coastSource([global,bering],global.id,70000,[65,-175])?.id,global.id)
 assert.equal(coastSource([global,bering],'',70000,[0,20])?.id,global.id)
 assert.equal(coastSource([global,bering],'',21000,[65,-175],2)?.id,global.id)
 assert.equal(coastSource([global,bering],'',21000,[65,-175],4)?.id,'bering')
 assert.equal(coastSource([global,bering],'bering',21000,[65,-175],2)?.id,'bering')
 assert.equal(coastSource([global,bering],'',70000,[65,-175],2)?.id,bering.id)
 assert.equal(coastSource([global,bering],'',21000,[65,-175],3.1,global.id)?.id,global.id)
 assert.equal(coastSource([global,bering],'',21000,[65,-175],2.9,bering.id)?.id,bering.id)
 assert.equal(coastSource([global,bering],'',21000,[65,-175],2.6,bering.id)?.id,global.id)
})
