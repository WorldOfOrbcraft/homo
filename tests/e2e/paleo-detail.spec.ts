import{test,expect}from'@playwright/test'
test('fine paleo terrain reads numeric ETOPO and survives moving the local viewport',async({page})=>{
 test.setTimeout(120000)
 await page.goto('/?age=20000&zoom=9&lat=38.5&lon=-9.2');await page.getByRole('button',{name:'回到地图'}).click()
 const terrain=page.locator('.terrain-canvas').first()
 await expect(terrain).toHaveAttribute('data-paleo-detail-status','ready',{timeout:90000})
 await expect(terrain).toHaveAttribute('data-paleo-detail-arcsec','15')
 await page.getByRole('button',{name:'缩小地图',exact:true}).click()
 await expect(terrain).toHaveAttribute('data-paleo-detail-status','ready',{timeout:90000})
})
