CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS sources (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL, publisher TEXT NOT NULL,
 accessed TEXT NOT NULL, locator TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS entities (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('taxon','environment','migration','culture','population','site','language','ethnicity')),
 name TEXT NOT NULL, scientific_name TEXT, summary TEXT NOT NULL,
 older REAL NOT NULL CHECK(older >= 0), younger REAL NOT NULL CHECK(younger >= 0 AND younger <= older),
 date_note TEXT NOT NULL, regions_json TEXT NOT NULL CHECK(json_valid(regions_json))
) STRICT;
CREATE TABLE IF NOT EXISTS entity_sources (
 entity_id TEXT NOT NULL REFERENCES entities(id), source_id TEXT NOT NULL REFERENCES sources(id),
 PRIMARY KEY(entity_id,source_id)
) STRICT;
CREATE TABLE IF NOT EXISTS claims (
 id TEXT PRIMARY KEY, entity_id TEXT NOT NULL REFERENCES entities(id), text TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS claim_sources (
 claim_id TEXT NOT NULL REFERENCES claims(id), source_id TEXT NOT NULL REFERENCES sources(id),
 PRIMARY KEY(claim_id,source_id)
) STRICT;
CREATE TABLE IF NOT EXISTS occurrences (
 id INTEGER PRIMARY KEY, entity_id TEXT NOT NULL REFERENCES entities(id), label TEXT NOT NULL,
 lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90), lon REAL NOT NULL CHECK(lon BETWEEN -180 AND 180),
 coordinate_type TEXT NOT NULL CHECK(coordinate_type = 'modern'),
 older REAL NOT NULL CHECK(older >= 0), younger REAL NOT NULL CHECK(younger >= 0 AND younger <= older)
) STRICT;
CREATE TABLE IF NOT EXISTS occurrence_sources (
 occurrence_id INTEGER NOT NULL REFERENCES occurrences(id), source_id TEXT NOT NULL REFERENCES sources(id),
 PRIMARY KEY(occurrence_id,source_id)
) STRICT;
CREATE TABLE IF NOT EXISTS relations (
 id TEXT PRIMARY KEY, from_id TEXT NOT NULL REFERENCES entities(id), to_id TEXT NOT NULL REFERENCES entities(id),
 type TEXT NOT NULL, explanation TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS relation_sources (
 relation_id TEXT NOT NULL REFERENCES relations(id), source_id TEXT NOT NULL REFERENCES sources(id),
 PRIMARY KEY(relation_id,source_id)
) STRICT;
CREATE INDEX IF NOT EXISTS entities_time ON entities(older,younger);
CREATE INDEX IF NOT EXISTS entities_kind ON entities(kind);
CREATE INDEX IF NOT EXISTS occurrences_entity ON occurrences(entity_id);
