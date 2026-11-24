import{test,expect}from'@playwright/test'
for(const failed of[false,true])test('regional coast retains outside background; failure='+failed,async({page})=>{
 const global={id:'geography-paleo-coasts-de-groeve-2022',name:'Global fixture',summary:'',data:{type:'paleo-coastlines',older_bp:26000,younger_bp:0,time_step_bp:500,coastlineBaseUrl:'/test-global'}},local={id:'local-fixture',name:'Local fixture',summary:'',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'regional-coast-v1',bbox:[-1,-1,1,1],coastlineBaseUrl:'/test-local'}}
 await page.route('**/api/map-layers',r=>r.fulfill({json:[global,local]}))
 await page.route('**/test-global/*',r=>r.fulfill(failed?{status:503,body:'unavailable'}:{json:{type:'MultiLineString',coordinates:[[[-2,0],[2,0]],[[-2,3],[2,3]]]}}))
 await page.route('**/test-local/*',r=>r.fulfill({json:{type:'MultiLineString',coordinates:[[[0,-.5],[0,.5]]]}}))
 await page.goto('/?age=21000&lat=0&lon=0&zoom=4&coastSource=local-fixture');await page.getByRole('button',{name:'回到地图'}).click()
 const map=page.locator('.map-canvas');await expect(map).toHaveAttribute('data-paleo-coast-lines',failed?'1':'4')
 if(failed)await expect(page.getByRole('region',{name:'主地图海岸控制'})).toContainText('区外全球岸线背景不可用')
 await page.getByRole('button',{name:'缩小地图',exact:true}).click();await expect(map).toHaveAttribute('data-paleo-coast-lines',failed?'1':'4')
})
