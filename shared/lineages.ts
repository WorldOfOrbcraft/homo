import { checkLineage, makeRef, type LineageTree } from '@dajiaohuang/orbcraft/content'
import type { Entity, Relation } from './model'

export function atlasLineages(entities: Entity[]): LineageTree[] {
  const groups=new Map<string,Entity[]>()
  for(const entity of entities){
    const record=entity.haplogroup
    if(entity.kind!=='haplogroup'||!record)continue
    const key=`${record.marker}:${record.treeVersion}`
    const group=groups.get(key)??[]
    group.push(entity)
    groups.set(key,group)
  }
  return Array.from(groups.values()).flatMap(group=>{
    const {marker,treeVersion}=group[0].haplogroup!
    const ids=new Set(group.map(entity=>entity.id))
    const id=group.map(entity=>entity.id).sort()[0]
    const name=marker==='Y'?'Y 染色体单倍群':'线粒体单倍群'
    const tree:LineageTree={
      id,ref:makeRef('homo','lineage',id),kind:marker==='Y'?'y-haplogroup':'mt-haplogroup',
      title:{en:marker==='Y'?'Y-DNA haplogroups':'Mitochondrial haplogroups',zh:name},version:treeVersion,
      nodes:group.map(entity=>{
        const record=entity.haplogroup!
        return {id:entity.id,parent:record.parentId&&ids.has(record.parentId)?record.parentId:null,
          label:entity.name,age:record.tmrca??record.formed,
          ageKind:record.tmrca?'tmrca':record.formed?'formed':undefined,
          ref:makeRef('homo','haplogroup',entity.id),claims:[]}
      }),
    }
    return checkLineage(tree).length?[]:[tree]
  })
}

export function sampleLineageRelations(relations: Relation[], entities: Entity[]): Relation[] {
  const samples=new Set(entities.filter(entity=>entity.kind==='ancient-sample').map(entity=>entity.id))
  const nodes=new Set(entities.filter(entity=>entity.kind==='haplogroup').map(entity=>entity.id))
  return relations.filter(relation=>samples.has(relation.from)&&nodes.has(relation.to)&&
    ['assigned-to','mt-haplogroup-assignment','mt-haplogroup-affinity','y-haplogroup-assignment'].includes(relation.type))
}
