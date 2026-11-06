import {test,expect} from '@playwright/test'
import {existsSync,readFileSync} from 'node:fs'
test.use({trace:'off',screenshot:'off',video:'off'})
test('admin save updates live categories and public view without rebuilding',async({page,request})=>{
  test.skip(!existsSync('.local/admin-key.txt'),'Local management credential required')
  const token=readFileSync('.local/admin-key.txt','utf8').trim()
  const initial=await(await request.get('/api/catalogue')).json()
  try{
    await page.goto('/admin')
    await page.getByRole('textbox',{name:'分类名称 evolution',exact:true}).waitFor()
    await page.getByLabel('管理密钥',{exact:true}).fill(token)
    await page.getByRole('textbox',{name:'分类名称 evolution',exact:true}).fill('人类演化·验证')
    await page.getByRole('button',{name:'保存到数据库'}).click()
    await expect(page.getByRole('status')).toContainText('保存成功')
    await page.goto('/')
    await expect(page.getByRole('checkbox',{name:/人类演化·验证/})).toBeVisible()
  }finally{
    const current=await(await request.get('/api/catalogue')).json()
    const response=await request.put('/api/catalogue',{headers:{Authorization:`Bearer ${token}`,'If-Match':String(current.revision)},data:initial})
    expect(response.status()).toBe(200)
  }
})
