CREATE TABLE IF NOT EXISTS entities (
 id text PRIMARY KEY,
 kind text NOT NULL,
 category_id text REFERENCES entities(id),
 name text NOT NULL,
 scientific_name text,
 summary text,
 body text,
 older_bp double precision,
 younger_bp double precision,
 data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(data)='object'),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(older_bp IS NULL OR younger_bp IS NULL OR older_bp>=younger_bp)
);
CREATE TABLE IF NOT EXISTS relations (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 from_id text NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
 to_id text NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
 kind text NOT NULL,
 description text,
 older_bp double precision,
 younger_bp double precision,
 data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(data)='object'),
 CHECK(from_id<>to_id),
 CHECK(older_bp IS NULL OR younger_bp IS NULL OR older_bp>=younger_bp)
);
CREATE INDEX IF NOT EXISTS entities_kind_category ON entities(kind,category_id);
CREATE INDEX IF NOT EXISTS entities_time ON entities(older_bp,younger_bp);
CREATE INDEX IF NOT EXISTS relations_from ON relations(from_id,kind);
CREATE INDEX IF NOT EXISTS relations_to ON relations(to_id,kind);
