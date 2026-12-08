// Catalogue search shared by the page and the read API. Matching is case- and accent-insensitive ("zlaty kun"
// finds "Zlatý kůň"), every whitespace-separated term must match, and names, scientific names, aliases and regions
// are searched. Results keep catalogue order within each rank: name matches first, then aliases, then the rest.
// Terms match anywhere inside a word ("rhoud" finds "Irhoud"). The Orbcraft 0.14.0 search index matches whole words
// and the prefix of the last word only, and orders by score, so it would change these results; see docs/performance.md.
export interface Searchable{name:string;scientificName?:string|null;aliases?:string[];regions:string[]}
export const normalize=(text:string)=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase()
export const terms=(query:string)=>normalize(query).split(/\s+/).filter(Boolean)
// The normalized names, aliases and regions of an entity object, computed on its first search. Catalogue entities
// are replaced, never edited, when the catalogue changes, so the cache follows the objects.
const folded=new WeakMap<Searchable,{names:string;aliases:string;regions:string}>()
function foldedOf(entity:Searchable){
 let value=folded.get(entity)
 if(!value)folded.set(entity,value={names:normalize(`${entity.name} ${entity.scientificName??''}`),aliases:normalize((entity.aliases??[]).join(' ')),regions:normalize(entity.regions.join(' '))})
 return value
}
// 0: every term in the name or scientific name; 1: in names or aliases; 2: anywhere; -1: no match.
export function rank(entity:Searchable,queryTerms:string[]):number{
 if(!queryTerms.length)return 0
 const{names,aliases,regions}=foldedOf(entity)
 if(queryTerms.every(t=>names.includes(t)))return 0
 if(queryTerms.every(t=>names.includes(t)||aliases.includes(t)))return 1
 return queryTerms.every(t=>names.includes(t)||aliases.includes(t)||regions.includes(t))?2:-1
}
export function search<T extends Searchable>(entities:readonly T[],query:string):T[]{
 const queryTerms=terms(query)
 if(!queryTerms.length)return entities.slice()
 const ranked:T[][]=[[],[],[]]
 for(const entity of entities){const r=rank(entity,queryTerms);if(r>=0)ranked[r].push(entity)}
 return ranked.flat()
}
