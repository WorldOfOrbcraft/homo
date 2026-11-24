import{test,expect}from'@playwright/test'
test('deep zoom loads real 30 or 90 metre land relief with ancient terrain enabled',async({page})=>{
 test.setTimeout(180000)
 await page.goto('/?age=20000&zoom=12&lat=38.75&lon=-9.1');await page.getByRole('button',{name:'回到地图'}).click()
 const terrain=page.locator('.terrain-canvas').first()
 await expect(terrain).toHaveAttribute('data-paleo-detail-status','ready',{timeout:150000})
 await expect(terrain).toHaveAttribute('data-paleo-land-resolution',/^(30|90)$/)
 await expect(terrain).not.toHaveAttribute('data-paleo-detail-size','64×64')
})
