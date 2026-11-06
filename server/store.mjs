import { neon } from '@neondatabase/serverless'
import { validateCatalogue } from './validate.mjs'
export const allowedKinds=['taxon','environment','migration','culture','population','site','language','ethnicity']
export function validateDocument(value) {
  validateCatalogue(value)
  if(!Array.isArray(value.categories)||!value.categories.length)throw new Error('分类不能为空')
  const ids=new Set(),kinds=new Set()
  for(const c of value.categories){
    if(!/^[a-z0-9-]+$/.test(c.id)||ids.has(c.id))throw new Error('分类 ID 无效或重复')
    ids.add(c.id)
    if(typeof c.label!=='string'||!c.label.trim()||c.label.length>40||!/^#[a-f0-9]{6}$/i.test(c.color))throw new Error('分类名称或颜色无效')
    if(!Array.isArray(c.kinds)||!c.kinds.length)throw new Error('分类必须绑定对象类型')
    for(const kind of c.kinds){if(!allowedKinds.includes(kind)||kinds.has(kind))throw new Error('对象类型无效或重复分类');kinds.add(kind)}
  }
  if(kinds.size!==allowedKinds.length)throw new Error('分类必须覆盖全部对象类型')
  return value
}
export function createStore(databaseUrl=process.env.DATABASE_URL) {
  if(!databaseUrl)throw new Error('DATABASE_URL is not configured')
  const sql=neon(databaseUrl)
  return {
    async read(){
      const [row]=await sql`SELECT document, revision, updated_at FROM homo_catalogue WHERE id = 'main'`
      if(!row)throw new Error('Database is not initialized')
      return {...row.document,revision:row.revision,updatedAt:row.updated_at}
    },
    async save(document,revision){
      validateDocument(document)
      const clean={version:document.version,timeBasis:document.timeBasis,categories:document.categories,sources:document.sources,entities:document.entities,relations:document.relations}
      const [row]=await sql`UPDATE homo_catalogue SET document=${JSON.stringify(clean)}::jsonb,revision=revision+1,updated_at=now() WHERE id='main' AND revision=${revision} RETURNING revision,updated_at`
      return row?{revision:row.revision,updatedAt:row.updated_at}:null
    },
    async health(){await sql`SELECT 1`;return true},
  }
}
