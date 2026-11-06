-- Keep conditional reads fresh even when an agent omits updated_at in a direct UPDATE.
CREATE OR REPLACE FUNCTION touch_entity_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.updated_at = clock_timestamp();
 RETURN NEW;
END;
$$;
-- statement-break
DROP TRIGGER IF EXISTS entity_updated_at ON entities;
-- statement-break
CREATE TRIGGER entity_updated_at BEFORE UPDATE ON entities
FOR EACH ROW EXECUTE FUNCTION touch_entity_updated_at();
