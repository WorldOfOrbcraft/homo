import { makeRef, type Dispersal } from '@dajiaohuang/orbcraft/content'
import type { LonLat } from '@dajiaohuang/orbcraft'
import type { Entity, Relation } from './model'
import { containsAge } from './time'

export const dispersalColor = '#f2cf83'
export interface MapLocation { position: LonLat; id: string; label: string }

export function dispersalsForMap(entities: Entity[]): Dispersal[] {
  return entities.flatMap(entity => {
    const record = entity.dispersal
    if (!record) return []
    const legs = record.legs.filter(leg => leg.route).map(({sourceId,locator,...leg}) => ({
      ...leg, claims: [`${sourceId}#${locator}`],
    }))
    if (!legs.length) return []
    return [{
      id: entity.id,
      ref: makeRef('homo','dispersal',entity.id),
      title: {en:entity.name,zh:entity.name},
      subject: makeRef('homo',record.subjectKind,record.subjectId),
      subjectKind: record.subjectKind,
      legs,
      claims: [...new Set(legs.flatMap(leg => leg.claims))],
    }]
  })
}

// Entities by id and the documented-at relations, built once per catalogue array and relation array: the map recomputes
// its sites on every timeline step.
const entitiesById = new WeakMap<readonly Entity[], Map<string, Entity>>()
const documentedAt = new WeakMap<readonly Relation[], Relation[]>()

/** Use each documented site's own age and location. Do not connect points. */
export function withMigrationSites(current: Entity[], catalogue: Entity[], relations: Relation[]): Entity[] {
  const migrationIds = new Set(current.filter(entity => entity.kind === 'migration').map(entity => entity.id))
  if (!migrationIds.size) return current
  const present = new Set(current.map(entity => entity.id))
  let byId = entitiesById.get(catalogue)
  if (!byId) entitiesById.set(catalogue, byId = new Map(catalogue.map(entity => [entity.id,entity])))
  let documented = documentedAt.get(relations)
  if (!documented) documentedAt.set(relations, documented = relations.filter(relation => relation.type === 'documented-at'))
  const added: Entity[] = []
  for (const relation of documented) {
    if (!migrationIds.has(relation.from) || present.has(relation.to)) continue
    const site = byId.get(relation.to)
    if (site?.kind !== 'site' || !site.places.length) continue
    present.add(site.id)
    added.push(site)
  }
  return added.length ? [...current,...added] : current
}

export function mapLocations(entities: Entity[], age: number, selected: string | null): MapLocation[] {
  const locations: MapLocation[] = []
  for (const entity of entities) for (const place of entity.places) {
    if (place.dated ? !containsAge(place,age) : selected !== entity.id) continue
    const note = place.dated ? '材料年代窗口，非连续占据' : '仅定位，年代未定'
    const locationNote = place.locationNote ? ` · ${place.locationNote}` : ''
    locations.push({position:[place.lon,place.lat],id:entity.id,label:`${entity.name} · ${place.label} · ${note}${locationNote}`})
  }
  const positions = new Set(locations.map(location => location.position.join(',')))
  for (const entity of entities) for (const leg of entity.dispersal?.legs ?? []) {
    if (leg.route || !containsAge(leg.time,age)) continue
    for (const anchor of [leg.from,leg.to]) {
      const key = anchor.position.join(',')
      if (positions.has(key)) continue
      positions.add(key)
      const label = anchor.label?.zh ?? anchor.label?.en ?? '端点'
      locations.push({position:anchor.position,id:entity.id,label:`${entity.name} · ${label} · 文献所列位置`})
    }
  }
  return locations
}
