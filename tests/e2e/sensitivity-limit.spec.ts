import{test,expect}from'@playwright/test'
import{readFileSync}from'node:fs'
test('limited GPU shows an explicit uncertainty display failure',async({page})=>{
 const r=JSON.parse(readFileSync('.local/openrig-homo/seats/environment/results/regions/bering/receipt.json','utf8'))
 await page.addInitScript(()=>{const original=WebGL2RenderingContext.prototype.getParameter;WebGL2RenderingContext.prototype.getParameter=function(p){return p===this.MAX_TEXTURE_SIZE?2048:original.call(this,p)}})
 await page.route('**/api/map-layers',route=>route.fulfill({json:[{id:'bering-limit',name:'Bering limit test',summary:'GPU limit',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'regional-coast-v1',band_grid:{width:3000,height:1500,originX:r.crop_centers[0],originY:r.crop_centers[1],step:1/60},coastlineBaseUrl:'/geography/estimates/bering'}}]}))
 await page.goto('/?age=123000');await page.getByRole('button',{name:'回到地图'}).click();await page.getByRole('button',{name:'海平面与海岸线',exact:true}).click();await page.getByRole('checkbox',{name:'古海岸图层'}).check()
 await expect(page.locator('.sensitivity-canvas')).toHaveAttribute('data-mask-status','unavailable')
 await expect(page.getByText(/此设备无法显示水位敏感性范围/)).toBeVisible()
 await expect.poll(async()=>Number(await page.locator('.map-canvas').getAttribute('data-paleo-coast-lines'))).toBeGreaterThan(0)
 await page.getByRole('checkbox',{name:'古海岸图层'}).uncheck();await expect(page.getByText(/此设备无法显示水位敏感性范围/)).toHaveCount(0)
})
