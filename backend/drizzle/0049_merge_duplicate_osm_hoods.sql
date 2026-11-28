-- Merge the 9 duplicate Beirut OSM hoods + Tripoli Zahrieh into their canonical
-- gazetteer rows (`nbhd:*` / `loc:*`) while keeping `hood:tell-chiha` (~1.1 km off)
-- and the 7 OSM-only hoods active in suggest, and keeping old
-- `/search?locationId=hood:...` links working via `canonical_location_id`.

ALTER TABLE search_locations
  ADD COLUMN IF NOT EXISTS canonical_location_id text REFERENCES search_locations(id) ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_locations_canonical_location_id_idx
  ON search_locations(canonical_location_id)
  WHERE canonical_location_id IS NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION search_osm_hood_canonical_target(osm_id text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE osm_id
    WHEN 'hood:ayn-el-mrayseh' THEN 'nbhd:ain-el-mreisseh'
    WHEN 'hood:manara'         THEN 'nbhd:manara'
    WHEN 'hood:monot'          THEN 'nbhd:monot'
    WHEN 'hood:moussaitbeh'    THEN 'nbhd:moussaitbeh'
    WHEN 'hood:qantari'        THEN 'nbhd:kantari'
    WHEN 'hood:qoreitem'       THEN 'nbhd:koreitem'
    WHEN 'hood:raoucheh'       THEN 'nbhd:raouche'
    WHEN 'hood:syoufi'         THEN 'nbhd:sioufi'
    WHEN 'hood:tallet-khayat'  THEN 'nbhd:tallet-el-khayat'
    WHEN 'hood:zahrieh'        THEN 'loc:trablous-ez-zahrieh'
    ELSE NULL
  END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION search_apply_osm_hood_redirect_tg()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_id text;
BEGIN
  IF NEW.kind = 'hood' THEN
    target_id := search_osm_hood_canonical_target(NEW.id);
    IF target_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM search_locations c WHERE c.id = target_id AND c.active
    ) THEN
      NEW.canonical_location_id := target_id;
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS search_locations_osm_hood_redirect_trg ON search_locations;
--> statement-breakpoint
CREATE TRIGGER search_locations_osm_hood_redirect_trg
  BEFORE INSERT OR UPDATE ON search_locations
  FOR EACH ROW
  WHEN (NEW.kind = 'hood')
  EXECUTE FUNCTION search_apply_osm_hood_redirect_tg();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION search_reconcile_osm_hood_merges()
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  merged_count integer := 0;
BEGIN
  WITH pairs(osm_id, canonical_id) AS (
    VALUES
      ('hood:ayn-el-mrayseh', 'nbhd:ain-el-mreisseh'),
      ('hood:manara',         'nbhd:manara'),
      ('hood:monot',          'nbhd:monot'),
      ('hood:moussaitbeh',    'nbhd:moussaitbeh'),
      ('hood:qantari',        'nbhd:kantari'),
      ('hood:qoreitem',       'nbhd:koreitem'),
      ('hood:raoucheh',       'nbhd:raouche'),
      ('hood:syoufi',         'nbhd:sioufi'),
      ('hood:tallet-khayat',  'nbhd:tallet-el-khayat'),
      ('hood:zahrieh',        'loc:trablous-ez-zahrieh')
  ),
  live_pairs AS (
    SELECT p.osm_id, p.canonical_id, c.kind AS canonical_kind, o.name_en, o.name_ar, o.slug
    FROM pairs p
    JOIN search_locations o ON o.id = p.osm_id AND o.kind = 'hood'
    JOIN search_locations c ON c.id = p.canonical_id AND c.active
  ),
  copied_names AS (
    INSERT INTO search_aliases (location_id, alias, normalized, language, source)
    SELECT lp.canonical_id, v.alias, '', v.lang, 'curated'
    FROM live_pairs lp
    CROSS JOIN LATERAL (
      VALUES
        (lp.name_en, 'en'),
        (lp.name_ar, 'ar'),
        (lp.slug, 'und')
    ) AS v(alias, lang)
    WHERE length(public.search_normalize(v.alias)) > 0
    ON CONFLICT DO NOTHING
    RETURNING 1
  ),
  copied_aliases AS (
    INSERT INTO search_aliases (location_id, alias, normalized, language, source)
    SELECT lp.canonical_id, a.alias, '', a.language, 'curated'
    FROM live_pairs lp
    JOIN search_aliases a ON a.location_id = lp.osm_id
    WHERE length(public.search_normalize(a.alias)) > 0
    ON CONFLICT DO NOTHING
    RETURNING 1
  ),
  linked AS (
    UPDATE search_locations o
    SET canonical_location_id = lp.canonical_id
    FROM live_pairs lp
    WHERE o.id = lp.osm_id
      AND o.canonical_location_id IS DISTINCT FROM lp.canonical_id
    RETURNING o.id
  ),
  migrated_recents AS (
    INSERT INTO user_search_recents (user_id, entity_type, entity_id, last_selected_at)
    SELECT r.user_id, lp.canonical_kind, lp.canonical_id, r.last_selected_at
    FROM user_search_recents r
    JOIN live_pairs lp ON r.entity_type = 'hood' AND r.entity_id = lp.osm_id
    ON CONFLICT (user_id, entity_type, entity_id)
    DO UPDATE SET last_selected_at = GREATEST(user_search_recents.last_selected_at, EXCLUDED.last_selected_at)
    RETURNING 1
  ),
  cleaned_recents AS (
    DELETE FROM user_search_recents r
    USING live_pairs lp
    WHERE r.entity_type = 'hood' AND r.entity_id = lp.osm_id
    RETURNING 1
  )
  SELECT count(*)::int INTO merged_count FROM live_pairs;

  RETURN merged_count;
END $$;
--> statement-breakpoint
SELECT search_reconcile_osm_hood_merges();
