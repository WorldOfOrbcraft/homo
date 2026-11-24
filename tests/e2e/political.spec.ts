import {test,expect} from '@playwright/test'

test('annual control crosses the era boundary, plays and reports coverage and errors',async({page})=>{
 let mode:'empty'|'error'='empty';const queries:URL[]=[]
 await page.route('**/api/political-geometry?*',async route=>{
  queries.push(new URL(route.request().url()))
  if(mode==='error')await route.fulfill({status:503,json:{error:'test failure'}})
  else await route.fulfill({json:{type:'FeatureCollection',features:[],coverage:'incomplete'}})
 })
 await page.goto('/?age=1950');await page.getByRole('button',{name:'回到地图'}).click()
 await expect(page.locator('.political-panel input[type=checkbox]')).toBeChecked()
 const panel=page.getByRole('region',{name:'年度政权地图'})
 await expect(panel.getByLabel('公历年份')).toHaveValue('1');await expect(panel.getByLabel('纪元')).toHaveValue('BCE')
 await panel.getByRole('button',{name:'后一年'}).click();await expect(panel.getByLabel('纪元')).toHaveValue('CE');await expect(panel.getByLabel('公历年份')).toHaveValue('1')
 await expect.poll(()=>queries.at(-1)?.searchParams.get('bp')).toBe('1949')
 const box=queries.at(-1)!.searchParams.get('bbox')!.split(',').map(Number);expect(box).toHaveLength(4);expect(box.every(Number.isFinite)).toBe(true)
 await expect(page.getByRole('status').filter({hasText:'政权疆界尚不可用'})).toBeVisible()
 await panel.getByLabel('公历年份').fill('2022');await expect.poll(()=>queries.at(-1)?.searchParams.get('bp')).toBe('-72')
 await panel.getByRole('button',{name:'播放年度'}).click();await expect.poll(()=>queries.at(-1)?.searchParams.get('bp')).toBe('-73');await panel.getByRole('button',{name:'暂停年度播放'}).click()
 mode='error';await panel.getByRole('button',{name:'后一年'}).click();await expect(page.getByRole('status').filter({hasText:'政权疆界暂不可用'})).toBeVisible()
})
