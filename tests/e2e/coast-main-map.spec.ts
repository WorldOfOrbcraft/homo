import{test,expect}from'@playwright/test'
test('coast controls live on the main map and preserve shared view state',async({page})=>{
 await page.goto('/?age=27000&lat=4&lon=106&zoom=4');await page.getByRole('button',{name:'回到地图'}).click()
 const bar=page.getByRole('region',{name:'主地图海岸控制'})
 await expect(bar.getByRole('checkbox',{name:'古海岸',exact:true})).toBeChecked()
 await bar.getByRole('combobox',{name:'主地图岸线区域'}).selectOption('geography-bering-0-130ka')
 await expect(page).toHaveURL(/coastSource=geography-bering-0-130ka/)
 await expect.poll(async()=>Number(await page.locator('.map-canvas').getAttribute('data-paleo-coast-lines'))).toBeGreaterThan(0)
 await page.reload();await page.getByRole('button',{name:'回到地图'}).click();await expect(bar.getByRole('combobox')).toHaveValue('geography-bering-0-130ka')
 await bar.getByRole('checkbox',{name:'古海岸',exact:true}).uncheck();await expect(page.locator('.map-canvas')).toHaveAttribute('data-paleo-coast-lines','0')
})
