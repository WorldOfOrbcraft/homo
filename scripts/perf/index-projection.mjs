// Offline check of database/proposals/004_light_data.sql in an in-memory Postgres (PGlite); never touches Neon.
// Loads N Cliopatria polity rows (database-shaped NDJSON kept outside the repository) plus synthetic located
// entities, then compares the current index projection with the proposed one: identical rows, and time per query.
//   node scripts/perf/index-projection.mjs <pglite package dir> <cliopatria-full.ndjson> [rows=400]
import{readFileSync}from'node:fs'
import{pathToFileURL}from'node:url'
import{join}from'node:path'
const[pgliteDir,ndjson,count='400']=process.argv.slice(2)
const{PGlite}=await import(pathToFileURL(join(pgliteDir,'dist/index.js')).href)
const db=new PGlite()
const schema=readFileSync(new URL('../../database/migrations/002_entities.sql',import.meta.url),'utf8')
await db.exec(schema)
const lines=readFileSync(ndjson,'utf8').split('\n').filter(Boolean).slice(0,Number(count))
for(const line of lines){const e=JSON.parse(line);await db.query('INSERT INTO entities(id,kind,name,summary,older_bp,younger_bp,data) VALUES($1,$2,$3,$4,$5,$6,$7)',[e.id,e.kind,e.name,e.summary,e.older_bp,e.younger_bp,JSON.stringify(e.data)])}
for(let i=0;i<200;i++)await db.query('INSERT INTO entities(id,kind,name,older_bp,younger_bp,data) VALUES($1,$2,$3,$4,$5,$6)',['site-'+i,'site','Site '+i,1000+i,i,JSON.stringify({date_text:'t'+i,regions:['r'],references:[{citation:'c'}],series:[{x:[1,2,3]}],geometries:[{role:'location',geometry:{type:'Point',coordinates:[i%180,i%90]}},{role:'distribution',geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]}}]})])
const bytes=(await db.query(`SELECT sum(octet_length(data::text))::bigint AS b FROM entities`)).rows[0].b
const current=`coalesce((SELECT jsonb_agg(g) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(data->'geometries')='array' THEN data->'geometries' ELSE '[]'::jsonb END) g WHERE g->'geometry'->>'type'='Point' AND g->>'role'='location'),'[]'::jsonb)`
const project=(source,locations)=>`SELECT id,CASE WHEN kind='category' THEN data ELSE jsonb_build_object('date_text',${source}->'date_text','regions',coalesce(${source}->'regions','[]'::jsonb),'geometries',${locations},'haplogroup',${source}->'haplogroup','ancient_sample',${source}->'ancient_sample','haplogroup_survey',${source}->'haplogroup_survey','legs',${source}->'legs','dispersal_subject',${source}->'dispersal_subject','references',CASE WHEN kind='migration' AND ${source} ? 'legs' THEN ${source}->'references' END) END AS data FROM entities WHERE kind<>'dataset' ORDER BY id`
const time=async sql=>{const runs=[];let rows;for(let i=0;i<7;i++){const t=performance.now();rows=(await db.query(sql)).rows;runs.push(performance.now()-t)}runs.sort((a,b)=>a-b);return{rows,median:runs[3]}}
const before=await time(project('data',current))
await db.exec(readFileSync(new URL('../../database/proposals/004_light_data.sql',import.meta.url),'utf8'))
const after=await time(project('light',`light->'geometries'`))
const same=JSON.stringify(before.rows)===JSON.stringify(after.rows)
console.log(JSON.stringify({entities:before.rows.length,dataJsonBytes:Number(bytes),identical:same,medianMs:{current:+before.median.toFixed(1),proposed:+after.median.toFixed(1)}}))
if(!same)process.exitCode=1
