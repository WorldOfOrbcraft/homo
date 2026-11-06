import{neon}from'@neondatabase/serverless'
import{readFileSync}from'node:fs'
import{validateEntity}from'../server/entities.mjs'
process.loadEnvFile('.env.local')
const sql=neon(process.env.DATABASE_URL)
const statements=[...readFileSync(new URL('../database/migrations/002_entities.sql',import.meta.url),'utf8').split(';'),...readFileSync(new URL('../database/migrations/003_entity_updates.sql',import.meta.url),'utf8').split('-- statement-break')].map(s=>s.trim()).filter(Boolean)
await sql.transaction(statements.map(s=>sql.query(s)))
const[count]=await sql`SELECT count(*)::int AS count FROM entities`
if(count.count){console.log('Two-table database already initialized; existing data preserved');process.exit(0)}
const doc=JSON.parse(readFileSync(new URL('../data/catalogue.json',import.meta.url),'utf8')),categories=JSON.parse(readFileSync(new URL('../data/default-categories.json',import.meta.url),'utf8'))
const rows=categories.map((c,index)=>({id:c.id,kind:'category',name:c.label,data:{color:c.color,kinds:c.kinds,sort_order:index}}))
for(const e of doc.entities)rows.push({id:e.id,kind:e.kind,category_id:categories.find(c=>c.kinds.includes(e.kind))?.id??null,name:e.name,scientific_name:e.scientificName??null,summary:e.summary,body:e.claims.map(c=>c.text).join('\n\n'),older_bp:e.older,younger_bp:e.younger,data:{date_text:e.dateNote,regions:e.regions,geometries:[],references:e.sourceIds.map(id=>doc.sources.find(s=>s.id===id)).filter(Boolean).map(s=>({citation:s.publisher+'. '+s.title+'.',title:s.title,url:s.url}))}})
for(const row of rows)validateEntity(row)
await sql.transaction(rows.map(e=>sql`INSERT INTO entities(id,kind,category_id,name,scientific_name,summary,body,older_bp,younger_bp,data) VALUES(${e.id},${e.kind},${e.category_id??null},${e.name},${e.scientific_name??null},${e.summary??null},${e.body??null},${e.older_bp??null},${e.younger_bp??null},${JSON.stringify(e.data)}::jsonb) ON CONFLICT(id) DO NOTHING`))
console.log('Initialized two-table database; no existing rows overwritten')
