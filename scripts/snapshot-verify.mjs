// Check an outage snapshot written by scripts/snapshot.mjs before it is committed or deployed. Reads only snapshot/;
// never opens the database. Exit code 1 when anything is wrong.
//   node scripts/snapshot-verify.mjs [--min-entities 2337]
// Checks: the manifest is complete and lists each file with its byte size and SHA-256; the files decode; the counts in
// the manifest match the files; every index entry (categories aside) has exactly one article with the same update time;
// the map source list is non-empty; and server/fallback.mjs accepts the snapshot and answers each covered route from it.
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{createHash}from'node:crypto'
import{loadSnapshot,resetSnapshotForTests,snapshotAnswer}from'../server/fallback.mjs'
const at=process.argv.indexOf('--min-entities'),minimum=at>0?Number(process.argv[at+1]):1
const dir=new URL('../snapshot/',import.meta.url),problems=[]
const fail=message=>problems.push(message)
let manifest
try{manifest=JSON.parse(readFileSync(new URL('manifest.json',dir),'utf8'))}catch{console.error('snapshot/manifest.json is missing or unreadable');process.exit(1)}
if(manifest.version!==1||manifest.complete!==true)fail('manifest is not version 1 and complete')
const files={}
for(const[name,file]of Object.entries(manifest.files??{})){
 let bytes
 try{bytes=readFileSync(new URL(file,dir))}catch{fail(`${file} is missing`);continue}
 const written=manifest.written?.[name],sha256=createHash('sha256').update(bytes).digest('hex')
 if(written?.bytes!==bytes.byteLength||written?.sha256!==sha256)fail(`${file}: size or SHA-256 differs from the manifest`)
 try{files[name]=JSON.parse(gunzipSync(bytes).toString('utf8'))}catch{fail(`${file} does not decode`)}
}
const{index,layers,entities:articles}=files
if(index&&articles&&layers){
 if(index.entities.length!==manifest.counts.entities)fail('index entry count differs from the manifest')
 if(articles.length!==manifest.counts.articles)fail('article count differs from the manifest')
 if(layers.length!==manifest.counts.layers||!layers.length)fail('map source count differs from the manifest or is zero')
 if(index.relations.length!==manifest.counts.relations)fail('relation count differs from the manifest')
 if(index.revision!==manifest.revision)fail('index revision differs from the manifest')
 if(index.entities.length<minimum)fail(`only ${index.entities.length} index entries; expected at least ${minimum} (the last complete read had 2,337)`)
 const byId=new Map()
 for(const article of articles){if(byId.has(article.entity.id))fail(`article ${article.entity.id} appears twice`);byId.set(article.entity.id,article)}
 for(const entity of index.entities.filter(entity=>entity.kind!=='category')){
  const article=byId.get(entity.id)
  if(!article)fail(`index entry ${entity.id} has no article`)
  else if(article.entity.updatedAt!==entity.updatedAt)fail(`article ${entity.id} has another update time than its index entry`)
 }
 resetSnapshotForTests()
 const loaded=loadSnapshot()
 if(!loaded)fail('server/fallback.mjs does not accept the snapshot')
 else{
  const url=path=>new URL(path,'http://localhost')
  if(snapshotAnswer(loaded,'/api/catalogue',url('/api/catalogue?view=index'))!==loaded.index)fail('no snapshot answer for the catalogue index')
  if(!snapshotAnswer(loaded,'/api/map-layers',url('/api/map-layers'))?.length)fail('no snapshot answer for the map sources')
  const sample=index.entities.find(entity=>entity.kind!=='category')
  if(sample&&snapshotAnswer(loaded,'/api/entity',url('/api/entity?id='+sample.id))?.entity.id!==sample.id)fail('no snapshot answer for an article')
 }
}
if(problems.length){for(const problem of problems.slice(0,40))console.error('✗ '+problem);if(problems.length>40)console.error(`… ${problems.length-40} more`);process.exit(1)}
console.log(`✓ snapshot ${manifest.revision}: ${manifest.counts.entities} index entries, ${manifest.counts.articles} articles, ${manifest.counts.layers} map sources, generated ${manifest.generatedAt}`)
