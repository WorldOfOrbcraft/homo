// Catalogue search for the page. Matching is case- and accent-insensitive ("zlaty kun" finds "Zlatý kůň"), every
// whitespace-separated term must occur somewhere, also inside a word ("rhoud" finds "Irhoud"), and names, scientific
// names, aliases and regions are searched. Results keep catalogue order within each rank: every term in the names
// first, then every term in names or aliases, then the rest. Matching is Orbcraft's createScanSearch; the ranks are
// scans over growing sets of fields, so the order is the site's own rather than the scan's scores. A one-word query
// needs only the scan of every field: the fields a hit reports are those that hold the word. A scan folds its text on
// its first search, so the two narrower ones are folded only when a query of several words first needs them.
import{createScanSearch,type ScanSearch}from'@dajiaohuang/orbcraft/content'
export interface Searchable{name:string;scientificName?:string|null;aliases?:string[];regions:string[]}
const fold=(text:string)=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase()
// Scans per entity list; the page keeps one list per catalogue and filter, so the text is folded once for it.
const scans=new WeakMap<readonly Searchable[],ScanSearch[]>()
function scansOf(entities:readonly Searchable[]){
 let value=scans.get(entities)
 if(!value){
  const names=(e:Searchable)=>[e.name,e.scientificName??''],aliases=(e:Searchable)=>e.aliases??[]
  const documents=(fields:(e:Searchable)=>Record<string,string[]>)=>entities.map((e,i)=>({ref:String(i),fields:fields(e)}))
  value=[documents(e=>({name:names(e)})),documents(e=>({name:names(e),alias:aliases(e)})),documents(e=>({name:names(e),alias:aliases(e),region:e.regions}))].map(d=>createScanSearch(d,{fold}))
  scans.set(entities,value)
 }
 return value
}
export function search<T extends Searchable>(entities:readonly T[],query:string):T[]{
 // The query is folded before it is split, as the terms were before ("¨" folds to a space and leaves no term).
 const words=fold(query).split(/\s+/).filter(Boolean),terms=words.join(' ')
 if(!terms)return entities.slice()
 const[names,labels,all]=scansOf(entities),rank=new Int8Array(entities.length).fill(-1)
 const hits=all.search(terms,{limit:Infinity})
 if(new Set(words).size===1)for(const hit of hits)rank[hit.index]=hit.fields.includes('name')?0:hit.fields.includes('alias')?1:2
 else if(hits.length){
  // Hits of a narrower scan are hits of the wider one, so it is searched only when the wider one found something.
  for(const hit of hits)rank[hit.index]=2
  const labelled=labels.search(terms,{limit:Infinity})
  for(const hit of labelled)rank[hit.index]=1
  if(labelled.length)for(const hit of names.search(terms,{limit:Infinity}))rank[hit.index]=0
 }
 const ranked:T[][]=[[],[],[]]
 entities.forEach((entity,i)=>{if(rank[i]>=0)ranked[rank[i]].push(entity)})
 return ranked.flat()
}
