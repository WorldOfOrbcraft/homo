import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
export const root = fileURLToPath(new URL('../', import.meta.url))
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
export function loadCatalogue() { return validateCatalogue(JSON.parse(readFileSync(new URL('../data/catalogue.json', import.meta.url), 'utf8'))) }
export function openDatabase(path = `${root}.local/homo.sqlite`) {
  if (path !== ':memory:') mkdirSync(`${root}.local`, { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
  db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY) STRICT;')
  const name = '001_initial'
  if (!db.prepare('SELECT name FROM migrations WHERE name = ?').get(name)) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(readFileSync(new URL('../database/migrations/001_initial.sql', import.meta.url), 'utf8'))
      db.prepare('INSERT INTO migrations VALUES (?)').run(name); db.exec('COMMIT')
    } catch (error) { db.exec('ROLLBACK'); db.close(); throw error }
  }
  return db
}
export function seed(db, catalogue) {
  const data = validateCatalogue(catalogue)
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const table of ['relation_sources','relations','occurrence_sources','occurrences','claim_sources','claims','entity_sources','entities','sources','metadata']) db.exec(`DELETE FROM ${table}`)
    for (const s of data.sources) db.prepare('INSERT INTO sources VALUES (?,?,?,?,?,?)').run(s.id,s.title,s.url,s.publisher,s.accessed,s.locator)
    for (const e of data.entities) {
      db.prepare('INSERT INTO entities VALUES (?,?,?,?,?,?,?,?,?)').run(e.id,e.kind,e.name,e.scientificName ?? null,e.summary,e.older,e.younger,e.dateNote,JSON.stringify(e.regions))
      for (const id of e.sourceIds) db.prepare('INSERT INTO entity_sources VALUES (?,?)').run(e.id,id)
      for (const c of e.claims) {
        db.prepare('INSERT INTO claims VALUES (?,?,?)').run(c.id,e.id,c.text)
        for (const id of c.sourceIds) db.prepare('INSERT INTO claim_sources VALUES (?,?)').run(c.id,id)
      }
      for (const p of e.places) {
        const result = db.prepare('INSERT INTO occurrences(entity_id,label,lat,lon,coordinate_type,older,younger) VALUES (?,?,?,?,?,?,?)').run(e.id,p.label,p.lat,p.lon,p.coordinateType,p.older,p.younger)
        for (const id of p.sourceIds) db.prepare('INSERT INTO occurrence_sources VALUES (?,?)').run(result.lastInsertRowid,id)
      }
    }
    for (const r of data.relations) {
      db.prepare('INSERT INTO relations VALUES (?,?,?,?,?)').run(r.id,r.from,r.to,r.type,r.explanation)
      for (const id of r.sourceIds) db.prepare('INSERT INTO relation_sources VALUES (?,?)').run(r.id,id)
    }
    db.prepare('INSERT INTO metadata VALUES (?,?)').run('version',String(data.version))
    db.prepare('INSERT INTO metadata VALUES (?,?)').run('timeBasis',data.timeBasis)
    db.prepare('INSERT INTO metadata VALUES (?,?)').run('catalogueHash',createHash('sha256').update(JSON.stringify(data)).digest('hex'))
    db.exec('COMMIT')
  } catch (error) { db.exec('ROLLBACK'); throw error }
}
export function readCatalogue(db) {
  const sourceIds = (table, column, id) => db.prepare(`SELECT source_id FROM ${table} WHERE ${column} = ? ORDER BY source_id`).all(id).map(r => r.source_id)
  return {
    version: Number(db.prepare("SELECT value FROM metadata WHERE key='version'").get()?.value),
    timeBasis: db.prepare("SELECT value FROM metadata WHERE key='timeBasis'").get()?.value,
    sources: db.prepare('SELECT * FROM sources ORDER BY id').all(),
    entities: db.prepare('SELECT * FROM entities ORDER BY older DESC,id').all().map(e => ({
      id:e.id,kind:e.kind,name:e.name,...(e.scientific_name ? {scientificName:e.scientific_name} : {}),summary:e.summary,older:e.older,younger:e.younger,dateNote:e.date_note,regions:JSON.parse(e.regions_json),
      sourceIds:sourceIds('entity_sources','entity_id',e.id),
      claims:db.prepare('SELECT id,text FROM claims WHERE entity_id=? ORDER BY id').all(e.id).map(c => ({...c,sourceIds:sourceIds('claim_sources','claim_id',c.id)})),
      places:db.prepare('SELECT * FROM occurrences WHERE entity_id=? ORDER BY id').all(e.id).map(p => ({label:p.label,lat:p.lat,lon:p.lon,coordinateType:p.coordinate_type,older:p.older,younger:p.younger,sourceIds:sourceIds('occurrence_sources','occurrence_id',p.id)})),
    })),
    relations:db.prepare('SELECT * FROM relations ORDER BY id').all().map(r => ({id:r.id,from:r.from_id,to:r.to_id,type:r.type,explanation:r.explanation,sourceIds:sourceIds('relation_sources','relation_id',r.id)})),
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = openDatabase()
  try {
    seed(db, loadCatalogue())
    const data = validateCatalogue(readCatalogue(db))
    mkdirSync(`${root}public`, {recursive:true})
    writeFileSync(`${root}public/catalogue.json`, `${JSON.stringify(data,null,2)}\n`)
    console.log(`Seeded and exported ${data.entities.length} entities, ${data.sources.length} sources. Foreign keys: ${db.prepare('PRAGMA foreign_key_check').all().length} violations.`)
  } finally { db.close() }
}
