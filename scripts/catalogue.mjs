import { readFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
export const root = fileURLToPath(new URL('../', import.meta.url))
import { validateCatalogue } from '../server/validate.mjs'
export { validateCatalogue }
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
