-- PROPOSAL, NOT APPLIED. Needs the user's approval and a healthy database; see docs/neon-compute.md.
-- The catalogue index reads a few small keys of entities.data, but any data->'key' access decompresses the
-- whole TOASTed jsonb value, including political boundaries and curves (about 180 MB of JSON for the Cliopatria
-- polities alone). A stored generated column keeps a light copy without geometries and series, with point
-- locations already filtered, so the index and article queries never touch the large values.
-- Writers are unaffected: the column is computed on insert and update.
ALTER TABLE entities ADD COLUMN IF NOT EXISTS light jsonb GENERATED ALWAYS AS (
 jsonb_set(data - 'geometries' - 'series','{geometries}',
  jsonb_path_query_array(data,'$.geometries[*] ? (@.role == "location" && @.geometry.type == "Point")'))
) STORED;
