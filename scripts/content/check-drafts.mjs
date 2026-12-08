// Machine checks for local content drafts (content-drafts/<batch>/*.json). Never touches the database.
//   node scripts/content/check-drafts.mjs <draft.json>...      (no arguments: every final pack, content-drafts/*/pack-final-*.json)
// Each entity must pass validateEntity once its review fields (keys starting with "_") are removed, carry Chinese
// name/summary/body, an English alias, evidence for its date, every reference must be cited by evidence, and ids
// must be unique across all drafts and against the local catalogue copies the repository can see.
import{readFileSync,readdirSync,existsSync,statSync}from'node:fs'
import{join,relative}from'node:path'
import{fileURLToPath}from'node:url'
import{validateEntity}from'../../server/entities.mjs'
const root=fileURLToPath(new URL('../../',import.meta.url))
const files=process.argv.slice(2)
if(!files.length){const base=join(root,'content-drafts');if(existsSync(base))for(const batch of readdirSync(base))if(statSync(join(base,batch)).isDirectory())for(const name of readdirSync(join(base,batch)))if(/^pack-final-.*\.json$/.test(name))files.push(join(base,batch,name))}
const han=/[一-鿿]/,latin=/[A-Za-z]/
const known=new Set()
for(const copy of ['.local/catalogue-full.json'])if(existsSync(join(root,copy)))for(const e of JSON.parse(readFileSync(join(root,copy),'utf8')).entities??[])known.add(e.id)
const seen=new Map(),problems=[]
let count=0
for(const file of files){
 const label=relative(root,file)
 let doc;try{doc=JSON.parse(readFileSync(file,'utf8'))}catch(error){problems.push(`${label}: invalid JSON (${error.message})`);continue}
 if(!Array.isArray(doc.entities))problems.push(`${label}: missing entities array`)
 for(const [index,entity] of (doc.entities??[]).entries()){
  count++
  const at=`${label} #${index} ${entity?.id??''}`
  const clean=JSON.parse(JSON.stringify(entity,(key,value)=>key.startsWith('_')?undefined:value))
  try{validateEntity(clean)}catch(error){problems.push(`${at}: validateEntity: ${error.message}`)}
  if(seen.has(entity.id))problems.push(`${at}: duplicate id (also in ${seen.get(entity.id)})`);else seen.set(entity.id,label)
  if(known.has(entity.id))problems.push(`${at}: id already in the local catalogue copy`)
  for(const field of ['name','summary','body'])if(!han.test(entity[field]??''))problems.push(`${at}: ${field} must be Chinese`)
  if(!(entity.data?.aliases??[]).some(alias=>latin.test(alias)))problems.push(`${at}: needs an English/original-language alias`)
  if(!han.test(entity.data?.date_text??'')&&(entity.older_bp!=null||entity.younger_bp!=null))problems.push(`${at}: dated entries need a Chinese date_text`)
  const evidence=entity._evidence
  if(!Array.isArray(evidence)||!evidence.length){problems.push(`${at}: missing _evidence`);continue}
  for(const [i,item] of evidence.entries())if(!item?.claim||!/^https?:\/\//.test(item.url??'')||!item.locator)problems.push(`${at}: _evidence[${i}] needs claim, url and locator`)
  const urls=new Set(evidence.map(item=>item.url))
  const refs=entity.data?.references??[]
  if(!refs.length)problems.push(`${at}: no references`)
  // Each reference must be backed by at least one evidence item from the same work (same DOI, or same URL).
  for(const ref of refs){const key=[ref.doi,ref.url].filter(Boolean);if(!evidence.some(item=>(ref.doi&&item.doi===ref.doi)||key.some(k=>item.url.includes(k.replace(/^https?:\/\/(dx\.)?doi\.org\//,'')))))problems.push(`${at}: reference without evidence: ${ref.citation?.slice(0,60)}`)}
  if(entity.older_bp!=null&&!evidence.some(item=>/(BP|ka|cal|年|ago|date|dated|测年)/i.test(item.claim)))problems.push(`${at}: no evidence item for the date`)
  if(!urls.size)problems.push(`${at}: evidence urls missing`)
 }
}
for(const problem of problems)console.log('✗ '+problem)
console.log(`${files.length} files, ${count} entities, ${problems.length} problems`)
process.exitCode=problems.length?1:0
