export function validateCatalogue(data) {
  const fail = message => { throw new Error(message) }
  if (data.version !== 1 || !data.timeBasis) fail('Unsupported catalogue version or missing time basis')
  for (const key of ['sources', 'entities', 'relations']) if (!Array.isArray(data[key])) fail(`Missing ${key}`)
  const ids = (items, type) => {
    const set = new Set()
    for (const item of items) {
      if (typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id) || set.has(item.id)) fail(`Invalid/duplicate ${type} ID`)
      set.add(item.id)
    }
    return set
  }
  const sourceIds = ids(data.sources, 'source'), entityIds = ids(data.entities, 'entity')
  ids(data.relations, 'relation')
  const refs = list => {
    if (!Array.isArray(list) || !list.length || new Set(list).size !== list.length || list.some(id => !sourceIds.has(id))) fail('Missing, duplicate or dangling source binding')
  }
  const text = value => { if (typeof value !== 'string' || !value.trim()) fail('Missing text') }
  const dates = item => { if (!Number.isFinite(item.older) || !Number.isFinite(item.younger) || item.younger < 0 || item.older < item.younger) fail('Invalid date interval') }
  for (const source of data.sources) {
    for (const key of ['title','publisher','locator','accessed']) text(source[key])
    if (!['http:', 'https:'].includes(new URL(source.url).protocol)) fail('Unsafe source URL')
  }
  const claimIds = new Set()
  for (const entity of data.entities) {
    if (!['taxon','environment','migration','culture','population','site','language','ethnicity'].includes(entity.kind)) fail('Invalid kind')
    for (const key of ['name','summary','dateNote']) text(entity[key])
    dates(entity); refs(entity.sourceIds)
    if (!Array.isArray(entity.regions) || !Array.isArray(entity.places) || !Array.isArray(entity.claims)) fail('Missing entity arrays')
    for (const region of entity.regions) text(region)
    for (const claim of entity.claims) {
      text(claim.id); text(claim.text); refs(claim.sourceIds)
      if (claimIds.has(claim.id)) fail('Duplicate claim ID'); claimIds.add(claim.id)
    }
    for (const place of entity.places) {
      text(place.label); dates(place); refs(place.sourceIds)
      if (place.coordinateType !== 'modern' || !Number.isFinite(place.lat) || Math.abs(place.lat) > 90 || !Number.isFinite(place.lon) || Math.abs(place.lon) > 180) fail('Invalid coordinates')
    }
  }
  for (const relation of data.relations) {
    if (!entityIds.has(relation.from) || !entityIds.has(relation.to)) fail('Dangling relation')
    text(relation.type); text(relation.explanation); refs(relation.sourceIds)
  }
  return data
}
