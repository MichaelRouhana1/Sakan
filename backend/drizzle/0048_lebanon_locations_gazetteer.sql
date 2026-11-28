-- Phase 1: Evolve search_locations + search_aliases into the canonical Lebanon
-- locations gazetteer (HDX COD-AB + curated urban neighborhoods + GeoNames aliases)
-- while preserving all 27 legacy area:<slug> rows, 18 city:<slug> rows, and the
-- OSM street/hood overlay untouched.

ALTER TABLE search_locations
  ALTER COLUMN kind TYPE varchar(16),
  ALTER COLUMN source TYPE varchar(16);
--> statement-breakpoint
ALTER TABLE search_locations
  ADD COLUMN IF NOT EXISTS pcode varchar(32),
  ADD COLUMN IF NOT EXISTS geoname_id integer,
  ADD COLUMN IF NOT EXISTS parent_id text REFERENCES search_locations(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS governorate_id text REFERENCES search_locations(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS district_id text REFERENCES search_locations(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS governorate_en text,
  ADD COLUMN IF NOT EXISTS governorate_ar text,
  ADD COLUMN IF NOT EXISTS selectable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS center geography(Point, 4326),
  ADD COLUMN IF NOT EXISTS boundary geography(MultiPolygon, 4326);
--> statement-breakpoint
ALTER TABLE search_locations
  DROP CONSTRAINT IF EXISTS search_locations_source,
  DROP CONSTRAINT IF EXISTS search_locations_shape;
--> statement-breakpoint
ALTER TABLE search_locations ADD CONSTRAINT search_locations_source
  CHECK (source IN ('manual', 'osm', 'cod_ab', 'geonames'));
--> statement-breakpoint
ALTER TABLE search_locations ADD CONSTRAINT search_locations_shape CHECK (
  (kind = 'governorate' AND parent_id IS NULL AND parent_city_id IS NULL AND parent_area_id IS NULL AND canonical_area IS NULL AND geom IS NULL) OR
  (kind = 'district' AND parent_id IS NOT NULL AND parent_city_id IS NULL AND parent_area_id IS NULL AND canonical_area IS NULL AND geom IS NULL) OR
  (kind = 'city' AND parent_city_id IS NULL AND canonical_area IS NULL AND parent_area_id IS NULL AND geom IS NULL) OR
  (kind = 'area' AND parent_city_id IS NOT NULL AND canonical_area IS NOT NULL AND parent_area_id IS NULL AND geom IS NULL) OR
  (kind = 'locality' AND canonical_area IS NOT NULL AND parent_area_id IS NULL AND geom IS NULL) OR
  (kind = 'neighborhood' AND canonical_area IS NOT NULL AND parent_area_id IS NULL AND geom IS NULL) OR
  (kind = 'street' AND parent_city_id IS NOT NULL AND parent_area_id IS NOT NULL AND canonical_area IS NULL AND geom IS NOT NULL AND lat IS NOT NULL) OR
  (kind = 'hood' AND parent_city_id IS NOT NULL AND parent_area_id IS NOT NULL AND canonical_area IS NULL AND geom IS NULL AND lat IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS search_locations_pcode_uq ON search_locations(pcode) WHERE pcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS search_locations_parent_id_idx ON search_locations(parent_id);
CREATE INDEX IF NOT EXISTS search_locations_governorate_id_idx ON search_locations(governorate_id);
CREATE INDEX IF NOT EXISTS search_locations_district_id_idx ON search_locations(district_id);
CREATE INDEX IF NOT EXISTS search_locations_selectable_name_idx ON search_locations(lower(name_en), name_en) WHERE active AND selectable;
CREATE INDEX IF NOT EXISTS search_locations_center_gist ON search_locations USING gist(center);
CREATE INDEX IF NOT EXISTS search_locations_boundary_gist ON search_locations USING gist(boundary);
--> statement-breakpoint
UPDATE search_locations SET selectable = true WHERE kind IN ('area', 'locality', 'neighborhood') AND selectable = false;
UPDATE search_locations
  SET center = ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
  WHERE lat IS NOT NULL AND lng IS NOT NULL AND center IS NULL;
--> statement-breakpoint
ALTER TABLE search_aliases DROP CONSTRAINT IF EXISTS search_aliases_source;
ALTER TABLE search_aliases ADD CONSTRAINT search_aliases_source
  CHECK (source IN ('canonical', 'institution', 'seed', 'curated', 'osm', 'cod_ab', 'geonames'));
--> statement-breakpoint
ALTER TABLE user_search_recents ALTER COLUMN entity_type TYPE varchar(16);
ALTER TABLE user_search_recents DROP CONSTRAINT IF EXISTS user_search_recents_type;
ALTER TABLE user_search_recents ADD CONSTRAINT user_search_recents_type
  CHECK (entity_type IN ('governorate', 'district', 'city', 'area', 'locality', 'neighborhood', 'campus', 'place', 'street', 'hood'));
--> statement-breakpoint
ALTER TABLE places
  ADD COLUMN IF NOT EXISTS location_id text REFERENCES search_locations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS places_location_id_idx ON places(location_id);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION search_refresh_place_aliases(target uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE p record; label_en text; label_ar text;
BEGIN
  SELECT q.*, l.name_ar AS area_ar INTO p FROM places q
    LEFT JOIN search_locations l ON (l.id = q.location_id OR (q.location_id IS NULL AND l.canonical_area = q.area AND l.selectable))
    WHERE q.id = target
    ORDER BY (l.id = q.location_id) DESC NULLS LAST
    LIMIT 1;
  DELETE FROM search_aliases WHERE place_id = target AND source = 'canonical';
  IF p.id IS NULL THEN RETURN; END IF;
  label_en := coalesce(nullif(btrim(p.building_name), ''), CASE WHEN p.kind = 'building' THEN 'Building in ' ELSE 'Apartment in ' END || p.area);
  label_ar := coalesce(nullif(btrim(p.building_name_ar), ''),
    CASE WHEN nullif(btrim(p.building_name), '') IS NOT NULL THEN p.building_name || ' — ' || coalesce(p.area_ar, p.area)
      ELSE CASE WHEN p.kind = 'building' THEN 'مبنى في ' ELSE 'شقة في ' END || coalesce(p.area_ar, p.area) END);
  INSERT INTO search_aliases(place_id, alias, normalized, language, source)
    VALUES (target, label_en, '', 'en', 'canonical'), (target, label_ar, '', 'ar', 'canonical') ON CONFLICT DO NOTHING;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION search_refresh_location_aliases(target text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE l record; p record;
BEGIN
  SELECT * INTO l FROM search_locations WHERE id = target;
  DELETE FROM search_aliases WHERE location_id = target AND source = 'canonical';
  IF l.id IS NULL THEN RETURN; END IF;
  INSERT INTO search_aliases(location_id, alias, normalized, language, source)
    SELECT target, v.alias, '', v.lang, 'canonical' FROM (VALUES
      (l.name_en, 'en'), (l.name_ar, 'ar'), (CASE WHEN l.kind <> 'street' THEN l.slug END, 'und'), (l.canonical_area, 'en')
    ) v(alias, lang) WHERE length(public.search_normalize(v.alias)) > 0 ON CONFLICT DO NOTHING;
  IF l.selectable THEN
    FOR p IN SELECT id FROM places WHERE location_id = l.id OR area = l.canonical_area LOOP
      PERFORM search_refresh_place_aliases(p.id);
    END LOOP;
  END IF;
END $$;
--> statement-breakpoint
UPDATE places p
SET location_id = l.id,
    city = COALESCE(NULLIF(btrim(p.city), ''), parent.name_en, l.district_en)
FROM search_locations l
LEFT JOIN search_locations parent ON parent.id = l.parent_city_id
WHERE l.canonical_area = p.area
  AND l.selectable
  AND (p.location_id IS DISTINCT FROM l.id OR p.city IS NULL);
