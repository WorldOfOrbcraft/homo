import type{Entity}from'./model'
import{containsAge}from'./time'
export function sceneCoverage(entities:Entity[],kinds:readonly string[],age:number){
 const records=entities.filter(e=>kinds.includes(e.kind)&&containsAge(e,age));let datedPlaces=0,undatedPlaces=0
 for(const e of records)for(const p of e.places){if(!p.dated)undatedPlaces++;else if(containsAge(p,age))datedPlaces++}
 return{records:records.length,datedPlaces,undatedPlaces}
}
