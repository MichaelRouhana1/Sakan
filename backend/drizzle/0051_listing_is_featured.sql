ALTER TABLE listings
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;
--> statement-breakpoint
DROP VIEW IF EXISTS listing_resolved;
--> statement-breakpoint
CREATE VIEW listing_resolved AS
SELECT
  l.*,
  CASE l.unit_type
    WHEN 'shared_bed' THEN 'shared_dorm_bed'
    WHEN 'private_room' THEN 'private_room'
    WHEN 'whole_apartment' THEN CASE WHEN l.property_type='studio' THEN 'studio' ELSE 'entire_apartment' END
  END AS listing_type,
  CASE l.gender_rule
    WHEN 'female_only' THEN 'girls_only'
    WHEN 'male_only' THEN 'boys_only'
    ELSE 'anyone'
  END AS gender_restriction,
  r.area,
  r.landmark,
  r.address_line,
  r.building_name,
  r.primary_campus_id,
  r.location,
  r.electricity,
  r.power_sources,
  r.power_hours,
  r.electricity_cuts_start,
  r.electricity_cuts_end,
  r.electricity_hours_on,
  r.electricity_cut_windows,
  r.water,
  r.water_sources,
  r.hot_water,
  r.wifi_included,
  r.router_ups,
  r.elevator_24_7,
  r.has_elevator,
  r.has_solar,
  r.generator_amperes,
  r.generator_included,
  r.concierge_included,
  r.cooking_gas_included,
  r.water_bill_included,
  r.building_fees_included,
  r.parking_included_in_rent,
  r.amenities,
  r.smoking_policy,
  r.pets_policy,
  r.guests_policy,
  r.quiet_hours,
  r.target_audience,
  p.kind AS place_kind,
  p.city,
  p.updated_at AS place_updated_at,
  resolve_place_sources(p,l.place_overrides,l.unit_amenities,l.amenity_overrides) AS effective_sources,
  unit_hidden_reason(l) AS hidden_reason
FROM listings l
JOIN places p ON p.id=l.place_id
CROSS JOIN LATERAL jsonb_populate_record(
  NULL::places,
  resolve_place_values(p,l.place_overrides,l.unit_amenities,l.amenity_overrides)
) r;
