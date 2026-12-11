import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import {
  CODAB_ADM3_DISPLAY_OVERRIDES,
  CODAB_LOCALITY_CURATED_ALIASES,
  CODAB_PCODE_TO_LEGACY_AREA,
  CURATED_URBAN_NEIGHBORHOODS,
  DISTRICT_DISPLAY,
  GOVERNORATE_DISPLAY,
  LEGACY_AREA_DISTRICT_AND_PCODES,
  LEGACY_CITY_TO_DISTRICT_PCODE,
  LEGACY_URBAN_NEIGHBORHOOD_META,
} from "./curated-neighborhoods.mjs";

const DATA_DIR = path.resolve(import.meta.dirname, "data");
const CODAB_DIR = path.join(DATA_DIR, "codab");
const GN_PLACES_FILE = path.join(DATA_DIR, "geonames_places", "LB.txt");
const GN_ALT_FILE = path.join(DATA_DIR, "geonames_alt", "LB.txt");

function slugify(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normKey(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, "")
    .toLowerCase()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىی]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function cleanAlias(raw) {
  const s = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (!s || s.length < 2 || s.length > 96) return null;
  if (/^https?:\/\//i.test(s) || /^Q\d+$/.test(s) || /^\d+$/.test(s)) return null;
  return s;
}

function detectLang(text) {
  if (/[\u0600-\u06ff]/.test(text)) return "ar";
  return "en";
}

function toMultiPolygonGeoJson(geom) {
  if (!geom) return null;
  if (geom.type === "MultiPolygon") return JSON.stringify(geom);
  if (geom.type === "Polygon") {
    return JSON.stringify({ type: "MultiPolygon", coordinates: [geom.coordinates] });
  }
  return null;
}

function loadGeoNames() {
  return Promise.all([
    readFile(GN_PLACES_FILE, "utf8"),
    readFile(GN_ALT_FILE, "utf8"),
  ]).then(([placesRaw, altRaw]) => {
    const byNorm = new Map();
    const byId = new Map();
    const ALLOWED_CLASSES = new Set(["A", "P"]);
    for (const line of placesRaw.split(/\r?\n/)) {
      if (!line) continue;
      const cols = line.split("\t");
      if (cols.length < 8) continue;
      const fclass = cols[6];
      if (!ALLOWED_CLASSES.has(fclass)) continue;
      const id = Number(cols[0]);
      const name = cols[1];
      const ascii = cols[2];
      const altCsv = cols[3];
      const lat = Number(cols[4]);
      const lng = Number(cols[5]);
      const fcode = cols[7];
      const pop = Number(cols[14] || 0);
      if (!Number.isFinite(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const entry = { id, name, ascii, lat, lng, fclass, fcode, pop, aliases: new Map() };
      const addAlias = (val, lang) => {
        const c = cleanAlias(val);
        if (!c) return;
        const k = normKey(c);
        if (!k) return;
        if (!entry.aliases.has(k)) entry.aliases.set(k, { alias: c, lang: lang || detectLang(c) });
      };
      addAlias(name, "en");
      addAlias(ascii, "en");
      if (altCsv) {
        for (const a of altCsv.split(",")) addAlias(a, null);
      }
      byId.set(id, entry);
      for (const k of entry.aliases.keys()) {
        let list = byNorm.get(k);
        if (!list) {
          list = [];
          byNorm.set(k, list);
        }
        list.push(entry);
      }
    }

    const ALLOWED_LANGS = new Set(["", "en", "ar", "fr"]);
    for (const line of altRaw.split(/\r?\n/)) {
      if (!line) continue;
      const cols = line.split("\t");
      if (cols.length < 4) continue;
      const id = Number(cols[1]);
      const lang = cols[2] ?? "";
      const altName = cols[3];
      if (!ALLOWED_LANGS.has(lang)) continue;
      const entry = byId.get(id);
      if (!entry) continue;
      const c = cleanAlias(altName);
      if (!c) continue;
      const k = normKey(c);
      if (!k) continue;
      if (!entry.aliases.has(k)) {
        entry.aliases.set(k, { alias: c, lang: lang || detectLang(c) });
      }
      let list = byNorm.get(k);
      if (!list) {
        list = [];
        byNorm.set(k, list);
      }
      if (!list.includes(entry)) list.push(entry);
    }

    return { byNorm, byId };
  });
}

function matchGeoName(gn, { names, lat, lng, wantClass, maxKm = 6 }) {
  const candidates = new Map();
  for (const raw of names) {
    const k = normKey(raw);
    if (!k) continue;
    for (const entry of gn.byNorm.get(k) ?? []) {
      if (wantClass && entry.fclass !== wantClass) continue;
      if (candidates.has(entry.id)) continue;
      const dist = lat != null && lng != null ? haversineKm(lat, lng, entry.lat, entry.lng) : 0;
      if (lat != null && lng != null && dist > maxKm) continue;
      candidates.set(entry.id, { entry, dist });
    }
  }
  if (!candidates.size) return null;
  const sorted = [...candidates.values()].sort((a, b) => {
    const classScore = (e) => (e.fclass === "P" ? 0 : 1);
    return (
      a.dist - b.dist ||
      classScore(a.entry) - classScore(b.entry) ||
      b.entry.pop - a.entry.pop ||
      a.entry.id - b.entry.id
    );
  });
  return sorted[0].entry;
}

const LEGACY_CURATED_ALIASES = {
  "area:achrafieh": ["Achrafieh", "Ashrafiyeh", "Ashrafiye", "Ashrafieh", "Achrafiye", "Achrafié", "2ashrafiye", "2ashrafieh", "اشرفية", "أشرفية", "الاشرفيه", "الأشرفية"],
  "area:hamra": ["Hamra", "7amra", "el7amra", "al7amra", "El Hamra", "Al Hamra", "حمرا", "الحمرا", "الحمراء"],
  "area:gemmayzeh": ["Gemmayzeh", "Gemmayze", "Gemayze", "Gemayzeh", "جميزة", "الجميزة"],
  "area:mar-mikhael": ["Mar Mikhael", "Mar Mikhail", "Mar Michael", "مار مخايل", "مار ميخائيل"],
  "area:ras-beirut": ["Ras Beirut", "Ras Bayrout", "Ras Beyrouth", "راس بيروت", "رأس بيروت"],
  "area:verdun": ["Verdun", "فردان"],
  "area:badaro": ["Badaro", "بدارو"],
  "area:jnah": ["Jnah", "Janah", "الجناح", "جناح"],
  "area:tariq-el-jdide": ["Tariq El Jdide", "Tariq El Jdideh", "Tarik El Jdide", "Tari2 El Jdide", "Tari2 Jdide", "طريق الجديدة"],
  "area:furn-el-chebbak": ["Furn El Chebbak", "Furn El Chebak", "Furn Ech-Chebbak", "Foron El Chebbak", "فرن الشباك"],
  "area:broummana": ["Broummana", "Brummana", "Broumana", "Broummana El-Matn", "برمانا"],
  "area:dbayeh": ["Dbayeh", "Dbaye", "ضبية"],
  "area:antelias": ["Antelias", "Antelyas", "أنطلياس", "انطلياس"],
  "area:fanar": ["Fanar", "Fanâr", "Fânar", "El Fanar", "فنار", "الفنار"],
  "area:dekwaneh": ["Dekwaneh", "Dekouaneh", "Dekouané", "Dekwane", "Dekouane", "Dekwene", "دكوانه", "الدكوانة"],
  "area:jounieh": ["Jounieh", "Juniyah", "Jounie", "جونية", "جونيه"],
  "area:kaslik": ["Kaslik", "Al Kaslik", "الكسليك", "كسليك"],
  "area:zouk-mosbeh": ["Zouk Mosbeh", "Zuq Mosbeh", "Zouk Mousbeh", "Zouk Mosbah", "ذوق مصبح", "زوق مصبح"],
  "area:byblos": ["Byblos", "Jbeil", "Jbayl", "Jubayl", "جبيل"],
  "area:aley": ["Aley", "Aaley", "Alayh", "عاليه"],
  "area:bhamdoun": ["Bhamdoun", "Bhamdun", "بحمدون"],
  "area:tripoli": ["Tripoli", "Trablous", "Tarabulus", "طرابلس"],
  "area:saida": ["Saida", "Sidon", "Sayda", "صيدا"],
  "area:tyre": ["Tyre", "Sour", "Sur", "صور"],
  "area:nabatieh": ["Nabatieh", "Nabatiyeh", "El Nabatieh", "النبطية"],
  "area:zahle": ["Zahle", "Zahleh", "Zahlé", "Zahlè", "زحلة"],
  "area:baalbek": ["Baalbek", "Baalbeck", "بعلبك"],
};

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");

  const [adm1Json, adm2Json, adm3Json, gn] = await Promise.all([
    readFile(path.join(CODAB_DIR, "lbn_admin1.geojson"), "utf8").then(JSON.parse),
    readFile(path.join(CODAB_DIR, "lbn_admin2.geojson"), "utf8").then(JSON.parse),
    readFile(path.join(CODAB_DIR, "lbn_admin3.geojson"), "utf8").then(JSON.parse),
    loadGeoNames(),
  ]);

  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });

  try {
    const summary = await sql.begin(async (tx) => {
      // Guard: OSM rows (excluding canonical_location_id redirect pointer) and OSM aliases must remain 100% untouched.
      const osmFingerprint = async () => {
        const [row] = await tx`
          SELECT
            (SELECT md5(coalesce(string_agg((to_jsonb(l) - 'canonical_location_id')::text, '|' ORDER BY l.id), '')) FROM search_locations l WHERE l.source = 'osm') AS locs,
            (SELECT md5(coalesce(string_agg(concat_ws(':', a.target_key, a.alias, a.source), '|' ORDER BY a.target_key, a.alias, a.source), '')) FROM search_aliases a WHERE a.source = 'osm') AS aliases
        `;
        return row;
      };
      const osmBefore = await osmFingerprint();

      const aliasQueue = [];
      const queueAlias = (locationId, alias, language, source) => {
        const c = cleanAlias(alias);
        if (!c) return;
        aliasQueue.push({ locationId, alias: c, language: language || detectLang(c), source });
      };

      const attachGeoNamesAliases = (locationId, gnEntry) => {
        if (!gnEntry) return;
        let count = 0;
        for (const { alias, lang } of gnEntry.aliases.values()) {
          if (count >= 20) break;
          queueAlias(locationId, alias, lang, "geonames");
          count++;
        }
      };

      // 1. Upsert 8 Governorates (ADM1)
      const govByPcode = new Map();
      for (const feat of adm1Json.features) {
        const p = feat.properties;
        const pcode = String(p.adm1_pcode).trim();
        const disp = GOVERNORATE_DISPLAY[pcode] ?? {
          slug: slugify(p.adm1_name),
          nameEn: String(p.adm1_name).trim(),
          nameAr: String(p.adm1_name1 || p.adm1_name).trim(),
          aliases: [],
        };
        const id = `gov:${disp.slug}`;
        const lat = Number(p.center_lat);
        const lng = Number(p.center_lon);
        const geojson = toMultiPolygonGeoJson(feat.geometry);
        const gnMatch = matchGeoName(gn, {
          names: [disp.nameEn, p.adm1_name, disp.nameAr, p.adm1_name1, ...disp.aliases],
          lat,
          lng,
          wantClass: "A",
          maxKm: 40,
        });

        await tx`
          INSERT INTO search_locations (
            id, kind, slug, pcode, geoname_id, name_en, name_ar,
            district_en, district_ar, governorate_en, governorate_ar,
            parent_id, governorate_id, district_id, parent_city_id,
            canonical_area, selectable, lat, lng, center, boundary,
            active, source, radius_m
          ) VALUES (
            ${id}, 'governorate', ${disp.slug}, ${pcode}, ${gnMatch?.id ?? null},
            ${disp.nameEn}, ${disp.nameAr},
            ${disp.nameEn}, ${disp.nameAr}, ${disp.nameEn}, ${disp.nameAr},
            NULL, NULL, NULL, NULL,
            NULL, false, ${lat}, ${lng},
            ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
            CASE WHEN ${geojson}::text IS NOT NULL THEN ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326))::geography END,
            true, 'cod_ab', 800
          )
          ON CONFLICT (id) DO UPDATE SET
            slug = EXCLUDED.slug,
            pcode = EXCLUDED.pcode,
            geoname_id = COALESCE(EXCLUDED.geoname_id, search_locations.geoname_id),
            name_en = EXCLUDED.name_en,
            name_ar = EXCLUDED.name_ar,
            district_en = EXCLUDED.district_en,
            district_ar = EXCLUDED.district_ar,
            governorate_en = EXCLUDED.governorate_en,
            governorate_ar = EXCLUDED.governorate_ar,
            lat = EXCLUDED.lat,
            lng = EXCLUDED.lng,
            center = EXCLUDED.center,
            boundary = EXCLUDED.boundary,
            active = true,
            source = 'cod_ab'
        `;

        queueAlias(id, p.adm1_name, "en", "cod_ab");
        if (p.adm1_name1) queueAlias(id, p.adm1_name1, "ar", "cod_ab");
        for (const a of disp.aliases) queueAlias(id, a, null, "curated");
        attachGeoNamesAliases(id, gnMatch);
        govByPcode.set(pcode, { id, ...disp });
      }

      // 2. Upsert 26 Districts (ADM2)
      const distByPcode = new Map();
      for (const feat of adm2Json.features) {
        const p = feat.properties;
        const pcode = String(p.adm2_pcode).trim();
        const govPcode = String(p.adm1_pcode).trim();
        const gov = govByPcode.get(govPcode);
        if (!gov) throw new Error(`Missing governorate ${govPcode} for district ${pcode}`);
        const disp = DISTRICT_DISPLAY[pcode] ?? {
          slug: slugify(p.adm2_name),
          nameEn: String(p.adm2_name).trim(),
          nameAr: String(p.adm2_name1 || p.adm2_name).trim(),
          aliases: [],
        };
        const id = `dist:${disp.slug}`;
        const lat = Number(p.center_lat);
        const lng = Number(p.center_lon);
        const geojson = toMultiPolygonGeoJson(feat.geometry);
        const gnMatch = matchGeoName(gn, {
          names: [disp.nameEn, p.adm2_name, disp.nameAr, p.adm2_name1, ...disp.aliases],
          lat,
          lng,
          wantClass: "A",
          maxKm: 30,
        });

        await tx`
          INSERT INTO search_locations (
            id, kind, slug, pcode, geoname_id, name_en, name_ar,
            district_en, district_ar, governorate_en, governorate_ar,
            parent_id, governorate_id, district_id, parent_city_id,
            canonical_area, selectable, lat, lng, center, boundary,
            active, source, radius_m
          ) VALUES (
            ${id}, 'district', ${disp.slug}, ${pcode}, ${gnMatch?.id ?? null},
            ${disp.nameEn}, ${disp.nameAr},
            ${disp.nameEn}, ${disp.nameAr}, ${gov.nameEn}, ${gov.nameAr},
            ${gov.id}, ${gov.id}, NULL, NULL,
            NULL, false, ${lat}, ${lng},
            ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
            CASE WHEN ${geojson}::text IS NOT NULL THEN ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326))::geography END,
            true, 'cod_ab', ${govPcode === "LB1" ? 400 : 800}
          )
          ON CONFLICT (id) DO UPDATE SET
            slug = EXCLUDED.slug,
            pcode = EXCLUDED.pcode,
            geoname_id = COALESCE(EXCLUDED.geoname_id, search_locations.geoname_id),
            name_en = EXCLUDED.name_en,
            name_ar = EXCLUDED.name_ar,
            district_en = EXCLUDED.district_en,
            district_ar = EXCLUDED.district_ar,
            governorate_en = EXCLUDED.governorate_en,
            governorate_ar = EXCLUDED.governorate_ar,
            parent_id = EXCLUDED.parent_id,
            governorate_id = EXCLUDED.governorate_id,
            lat = EXCLUDED.lat,
            lng = EXCLUDED.lng,
            center = EXCLUDED.center,
            boundary = EXCLUDED.boundary,
            active = true,
            source = 'cod_ab'
        `;

        queueAlias(id, p.adm2_name, "en", "cod_ab");
        if (p.adm2_name1) queueAlias(id, p.adm2_name1, "ar", "cod_ab");
        for (const a of disp.aliases) queueAlias(id, a, null, "curated");
        attachGeoNamesAliases(id, gnMatch);
        distByPcode.set(pcode, { id, govId: gov.id, govNameEn: gov.nameEn, govNameAr: gov.nameAr, ...disp });
      }

      // 3. Link all 18 legacy city:<slug> rows to their governorate & district (keeping IDs untouched)
      for (const [cityId, distPcode] of Object.entries(LEGACY_CITY_TO_DISTRICT_PCODE)) {
        const dist = distByPcode.get(distPcode);
        if (!dist) continue;
        await tx`
          UPDATE search_locations
          SET parent_id = ${dist.id},
              governorate_id = ${dist.govId},
              district_id = ${dist.id},
              governorate_en = ${dist.govNameEn},
              governorate_ar = ${dist.govNameAr},
              district_en = ${dist.nameEn},
              district_ar = ${dist.nameAr},
              center = CASE WHEN lat IS NOT NULL AND lng IS NOT NULL THEN ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography ELSE center END
          WHERE id = ${cityId} AND kind = 'city'
        `;
      }

      // 4. Filter real COD-AB ADM3 localities (skip Conflict / unnamed Litige cadastral slivers; keep explicit overrides)
      const validAdm3 = adm3Json.features.filter((f) => {
        const p = f.properties;
        const pcode = String(p.adm3_pcode ?? "").trim();
        if (!pcode || pcode === "0" || p.adm1_pcode === "Conflict" || p.adm2_pcode === "Conflict") return false;
        if (CODAB_ADM3_DISPLAY_OVERRIDES[pcode]) return true;
        return Boolean(p.adm3_name && !/^(Conflict|Litige)$/i.test(String(p.adm3_name).trim()));
      });

      // Track duplicate English names across ADM3 so every slug & canonical_area is unique
      const existingCanonical = new Set(
        (await tx`SELECT canonical_area FROM search_locations WHERE canonical_area IS NOT NULL`).map((r) =>
          r.canonical_area.toLowerCase(),
        ),
      );

      const adm3NameCounts = new Map();
      for (const feat of validAdm3) {
        const p = feat.properties;
        const pcode = String(p.adm3_pcode).trim();
        if (CODAB_PCODE_TO_LEGACY_AREA[pcode]) continue;
        const ov = CODAB_ADM3_DISPLAY_OVERRIDES[pcode];
        const nameEn = (ov?.nameEn ?? String(p.adm3_name).trim()).replace(/\s+/g, " ");
        const k = nameEn.toLowerCase();
        adm3NameCounts.set(k, (adm3NameCounts.get(k) ?? 0) + 1);
      }

      const usedSlugsByKind = new Map([
        ["locality", new Set()],
        ["neighborhood", new Set()],
      ]);
      const adm3GeomByPcode = new Map();

      let codabLocalitiesUpserted = 0;
      let codabBeirutQuartersUpserted = 0;
      let legacyAreasEnriched = 0;

      for (const feat of validAdm3) {
        const p = feat.properties;
        const pcode = String(p.adm3_pcode).trim();
        const distPcode = String(p.adm2_pcode).trim();
        const dist = distByPcode.get(distPcode);
        if (!dist) continue;
        const lat = Number(p.center_lat);
        const lng = Number(p.center_lon);
        const geojson = toMultiPolygonGeoJson(feat.geometry);
        if (geojson) adm3GeomByPcode.set(pcode, geojson);

        const rawNameEn = String(p.adm3_name).trim().replace(/\s+/g, " ");
        const rawNameAr = String(p.adm3_name1 || rawNameEn).trim().replace(/\s+/g, " ");
        const legacyAreaId = CODAB_PCODE_TO_LEGACY_AREA[pcode];

        if (legacyAreaId) {
          // Enrich the existing legacy area:<slug> row in place without changing its id or canonical_area
          const [legacyRow] = await tx`
            SELECT id, name_en, name_ar, canonical_area FROM search_locations WHERE id = ${legacyAreaId}
          `;
          if (legacyRow) {
            const gnMatch = matchGeoName(gn, {
              names: [legacyRow.name_en, rawNameEn, legacyRow.name_ar, rawNameAr],
              lat,
              lng,
              maxKm: 6,
            });
            await tx`
              UPDATE search_locations
              SET pcode = ${pcode},
                  geoname_id = COALESCE(${gnMatch?.id ?? null}, geoname_id),
                  parent_id = ${dist.id},
                  governorate_id = ${dist.govId},
                  district_id = ${dist.id},
                  governorate_en = ${dist.govNameEn},
                  governorate_ar = ${dist.govNameAr},
                  district_en = ${dist.nameEn},
                  district_ar = ${dist.nameAr},
                  selectable = true,
                  center = COALESCE(ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography),
                  boundary = CASE WHEN ${geojson}::text IS NOT NULL THEN ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326))::geography ELSE boundary END
              WHERE id = ${legacyAreaId}
            `;
            queueAlias(legacyAreaId, rawNameEn, "en", "cod_ab");
            queueAlias(legacyAreaId, rawNameAr, "ar", "cod_ab");
            attachGeoNamesAliases(legacyAreaId, gnMatch);
            legacyAreasEnriched++;
            continue;
          }
        }

        const ov = CODAB_ADM3_DISPLAY_OVERRIDES[pcode];
        let nameEn = (ov?.nameEn ?? rawNameEn).replace(/\s+/g, " ");
        const nameAr = (ov?.nameAr ?? rawNameAr).replace(/\s+/g, " ");
        const isBeirutQuarter = distPcode === "LB11";
        const kind = isBeirutQuarter ? "neighborhood" : "locality";

        // Disambiguate if duplicate name across districts or collision with existing canonical_area
        let canonicalArea = nameEn;
        const dupName = (adm3NameCounts.get(nameEn.toLowerCase()) ?? 0) > 1;
        if (dupName || existingCanonical.has(canonicalArea.toLowerCase())) {
          // Check if it already exists with this pcode (re-run idempotency)
          const [existingByPcode] = await tx`
            SELECT canonical_area FROM search_locations WHERE pcode = ${pcode}
          `;
          if (existingByPcode?.canonical_area) {
            canonicalArea = existingByPcode.canonical_area;
          } else {
            canonicalArea = `${nameEn} (${dist.nameEn})`;
            if (existingCanonical.has(canonicalArea.toLowerCase())) {
              canonicalArea = `${nameEn} (${pcode})`;
            }
          }
        }
        existingCanonical.add(canonicalArea.toLowerCase());

        let baseSlug = slugify(canonicalArea);
        const slugSet = usedSlugsByKind.get(kind);
        let slug = baseSlug;
        if (slugSet.has(slug)) {
          slug = `${baseSlug}-${slugify(dist.nameEn)}`;
          if (slugSet.has(slug)) slug = `${baseSlug}-${pcode}`;
        }
        slugSet.add(slug);

        const id = `${isBeirutQuarter ? "nbhd" : "loc"}:${slug}`;
        const parentCityId = isBeirutQuarter ? "city:beirut" : null;
        const parentId = isBeirutQuarter ? "city:beirut" : dist.id;
        const gnMatch = matchGeoName(gn, {
          names: [nameEn, rawNameEn, nameAr, rawNameAr, ...(ov?.aliases ?? [])],
          lat,
          lng,
          maxKm: 5,
        });

        await tx`
          INSERT INTO search_locations (
            id, kind, slug, pcode, geoname_id, name_en, name_ar,
            district_en, district_ar, governorate_en, governorate_ar,
            parent_id, governorate_id, district_id, parent_city_id,
            canonical_area, selectable, lat, lng, center, boundary,
            active, source, radius_m
          ) VALUES (
            ${id}, ${kind}, ${slug}, ${pcode}, ${gnMatch?.id ?? null},
            ${nameEn}, ${nameAr},
            ${dist.nameEn}, ${dist.nameAr}, ${dist.govNameEn}, ${dist.govNameAr},
            ${parentId}, ${dist.govId}, ${dist.id}, ${parentCityId},
            ${canonicalArea}, true, ${lat}, ${lng},
            ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
            CASE WHEN ${geojson}::text IS NOT NULL THEN ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326))::geography END,
            true, 'cod_ab', ${isBeirutQuarter ? 400 : 800}
          )
          ON CONFLICT (id) DO UPDATE SET
            slug = EXCLUDED.slug,
            pcode = EXCLUDED.pcode,
            geoname_id = COALESCE(EXCLUDED.geoname_id, search_locations.geoname_id),
            name_en = EXCLUDED.name_en,
            name_ar = EXCLUDED.name_ar,
            district_en = EXCLUDED.district_en,
            district_ar = EXCLUDED.district_ar,
            governorate_en = EXCLUDED.governorate_en,
            governorate_ar = EXCLUDED.governorate_ar,
            parent_id = EXCLUDED.parent_id,
            governorate_id = EXCLUDED.governorate_id,
            district_id = EXCLUDED.district_id,
            parent_city_id = EXCLUDED.parent_city_id,
            canonical_area = EXCLUDED.canonical_area,
            selectable = true,
            lat = EXCLUDED.lat,
            lng = EXCLUDED.lng,
            center = EXCLUDED.center,
            boundary = EXCLUDED.boundary,
            active = true,
            source = 'cod_ab'
        `;

        if (!/^litige$/i.test(rawNameEn)) queueAlias(id, rawNameEn, "en", "cod_ab");
        queueAlias(id, rawNameAr, "ar", "cod_ab");
        for (const a of ov?.aliases ?? []) queueAlias(id, a, null, "curated");
        attachGeoNamesAliases(id, gnMatch);
        if (isBeirutQuarter) codabBeirutQuartersUpserted++;
        else codabLocalitiesUpserted++;
      }

      // 5. Enrich multi-cadaster legacy city areas (Jounieh, Bhamdoun, Tripoli, Saida, Tyre, Nabatieh, Zahle)
      for (const [legacyAreaId, cfg] of Object.entries(LEGACY_AREA_DISTRICT_AND_PCODES)) {
        const dist = distByPcode.get(cfg.districtPcode);
        if (!dist) continue;
        const [legacyRow] = await tx`
          SELECT id, name_en, name_ar, lat, lng FROM search_locations WHERE id = ${legacyAreaId}
        `;
        if (!legacyRow) continue;
        const gnMatch = matchGeoName(gn, {
          names: [legacyRow.name_en, legacyRow.name_ar, ...(LEGACY_CURATED_ALIASES[legacyAreaId] ?? [])],
          lat: legacyRow.lat,
          lng: legacyRow.lng,
          maxKm: 8,
        });
        const geoms = cfg.pcodes.map((pc) => adm3GeomByPcode.get(pc)).filter(Boolean);
        await tx`
          UPDATE search_locations
          SET geoname_id = COALESCE(${gnMatch?.id ?? null}, geoname_id),
              parent_id = ${dist.id},
              governorate_id = ${dist.govId},
              district_id = ${dist.id},
              governorate_en = ${dist.govNameEn},
              governorate_ar = ${dist.govNameAr},
              district_en = ${dist.nameEn},
              district_ar = ${dist.nameAr},
              selectable = true,
              center = ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
              boundary = CASE
                WHEN ${geoms.length} > 0 THEN (
                  SELECT ST_Multi(ST_MakeValid(ST_Union(ST_SetSRID(ST_GeomFromGeoJSON(g), 4326))))::geography
                  FROM unnest(${tx.array(geoms)}::text[]) AS g
                )
                ELSE boundary
              END
          WHERE id = ${legacyAreaId}
        `;
        attachGeoNamesAliases(legacyAreaId, gnMatch);
        legacyAreasEnriched++;
      }

      // 6. Enrich legacy urban sub-neighborhoods (Hamra, Mar Mikhael, Gemmayzeh, Verdun, Jnah, Badaro, Tariq El Jdide, Kaslik)
      for (const [legacyAreaId, meta] of Object.entries(LEGACY_URBAN_NEIGHBORHOOD_META)) {
        const dist = distByPcode.get(meta.districtPcode);
        if (!dist) continue;
        const [legacyRow] = await tx`
          SELECT id, name_en, name_ar, lat, lng FROM search_locations WHERE id = ${legacyAreaId}
        `;
        if (!legacyRow) continue;
        const gnMatch = matchGeoName(gn, {
          names: [legacyRow.name_en, legacyRow.name_ar, ...(LEGACY_CURATED_ALIASES[legacyAreaId] ?? [])],
          lat: legacyRow.lat,
          lng: legacyRow.lng,
          maxKm: 5,
        });
        await tx`
          UPDATE search_locations
          SET geoname_id = COALESCE(${gnMatch?.id ?? null}, geoname_id),
              parent_id = ${meta.parentCityId},
              governorate_id = ${dist.govId},
              district_id = ${dist.id},
              governorate_en = ${dist.govNameEn},
              governorate_ar = ${dist.govNameAr},
              district_en = ${dist.nameEn},
              district_ar = ${dist.nameAr},
              selectable = true,
              center = ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
          WHERE id = ${legacyAreaId}
        `;
        attachGeoNamesAliases(legacyAreaId, gnMatch);
        legacyAreasEnriched++;
      }

      // 7. Upsert curated Beirut & urban student neighborhoods (non-colliding)
      let curatedNeighborhoodsUpserted = 0;
      for (const n of CURATED_URBAN_NEIGHBORHOODS) {
        const dist = distByPcode.get(n.districtPcode);
        if (!dist) continue;
        const id = `nbhd:${n.slug}`;
        const parentId = n.cityId ?? dist.id;
        const gnMatch = matchGeoName(gn, {
          names: [n.nameEn, n.nameAr, ...n.aliases],
          lat: n.lat,
          lng: n.lng,
          maxKm: 4,
        });
        await tx`
          INSERT INTO search_locations (
            id, kind, slug, pcode, geoname_id, name_en, name_ar,
            district_en, district_ar, governorate_en, governorate_ar,
            parent_id, governorate_id, district_id, parent_city_id,
            canonical_area, selectable, lat, lng, center, boundary,
            active, source, radius_m
          ) VALUES (
            ${id}, 'neighborhood', ${n.slug}, NULL, ${gnMatch?.id ?? null},
            ${n.nameEn}, ${n.nameAr},
            ${dist.nameEn}, ${dist.nameAr}, ${dist.govNameEn}, ${dist.govNameAr},
            ${parentId}, ${dist.govId}, ${dist.id}, ${n.cityId},
            ${n.nameEn}, true, ${n.lat}, ${n.lng},
            ST_SetSRID(ST_MakePoint(${n.lng}, ${n.lat}), 4326)::geography,
            NULL,
            true, 'manual', ${n.cityId === "city:beirut" ? 400 : 800}
          )
          ON CONFLICT (id) DO UPDATE SET
            name_en = EXCLUDED.name_en,
            name_ar = EXCLUDED.name_ar,
            geoname_id = COALESCE(EXCLUDED.geoname_id, search_locations.geoname_id),
            district_en = EXCLUDED.district_en,
            district_ar = EXCLUDED.district_ar,
            governorate_en = EXCLUDED.governorate_en,
            governorate_ar = EXCLUDED.governorate_ar,
            parent_id = EXCLUDED.parent_id,
            governorate_id = EXCLUDED.governorate_id,
            district_id = EXCLUDED.district_id,
            parent_city_id = EXCLUDED.parent_city_id,
            canonical_area = EXCLUDED.canonical_area,
            selectable = true,
            lat = EXCLUDED.lat,
            lng = EXCLUDED.lng,
            center = EXCLUDED.center,
            active = true
        `;
        for (const a of n.aliases) queueAlias(id, a, null, "curated");
        attachGeoNamesAliases(id, gnMatch);
        curatedNeighborhoodsUpserted++;
      }

      // 8. Ensure all curated legacy spelling/Arabizi aliases (Achrafieh/Ashrafieh/2ashrafieh/الأشرفية, 7amra, etc.)
      // plus everyday English aliases on existing COD-AB localities (survives re-imports).
      for (const [locationId, aliases] of Object.entries({
        ...LEGACY_CURATED_ALIASES,
        ...CODAB_LOCALITY_CURATED_ALIASES,
        "loc:trablous-ez-zahrieh": ["Zahrieh", "El Zahrieh", "Az Zahrieh", "الزهرية", "الزاهرية"],
      })) {
        for (const alias of aliases) {
          queueAlias(locationId, alias, null, "curated");
        }
      }

      // Batch insert all queued aliases (idempotent via ON CONFLICT DO NOTHING)
      const dedupedAliases = new Map();
      for (const item of aliasQueue) {
        const key = `${item.locationId}\0${item.alias}\0${item.source}`;
        if (!dedupedAliases.has(key)) dedupedAliases.set(key, item);
      }
      const allAliases = [...dedupedAliases.values()];
      const CHUNK = 1000;
      let aliasesInserted = 0;
      for (let i = 0; i < allAliases.length; i += CHUNK) {
        const slice = allAliases.slice(i, i + CHUNK).map((x) => ({
          location_id: x.locationId,
          alias: x.alias,
          language: x.language,
          source: x.source,
        }));
        const inserted = await tx`
          INSERT INTO search_aliases (location_id, alias, normalized, language, source)
          SELECT r.location_id, r.alias, '', r.language, r.source
          FROM jsonb_to_recordset(${sql.json(slice)})
            AS r(location_id text, alias text, language text, source text)
          WHERE length(public.search_normalize(r.alias)) > 0
          ON CONFLICT DO NOTHING
          RETURNING id
        `;
        aliasesInserted += inserted.length;
      }

      // 9. Backfill places.location_id and places.city for every existing place
      const placesBackfilled = await tx`
        UPDATE places p
        SET location_id = l.id,
            city = COALESCE(NULLIF(btrim(p.city), ''), parent.name_en, l.district_en)
        FROM search_locations l
        LEFT JOIN search_locations parent ON parent.id = l.parent_city_id
        WHERE l.canonical_area = p.area
          AND l.selectable
          AND (p.location_id IS DISTINCT FROM l.id OR p.city IS NULL)
        RETURNING p.id
      `;

      // 10. Reconcile the 10 duplicate OSM hoods (9 Beirut + Tripoli Zahrieh) onto their canonical
      // gazetteer rows (`nbhd:*` / `loc:*`), copying any OSM aliases & setting `canonical_location_id`.
      let osmHoodsMerged = 0;
      const [hasReconcileFn] = await tx`
        SELECT 1 AS ok FROM pg_proc WHERE proname = 'search_reconcile_osm_hood_merges' LIMIT 1
      `;
      if (hasReconcileFn) {
        const [m] = await tx`SELECT search_reconcile_osm_hood_merges() AS merged`;
        osmHoodsMerged = Number(m?.merged ?? 0);
      }

      // Verify OSM rows untouched (excluding canonical_location_id redirect link)
      const osmAfter = await osmFingerprint();
      if (osmBefore.locs !== osmAfter.locs || osmBefore.aliases !== osmAfter.aliases) {
        throw new Error("Aborting: OSM search_locations or search_aliases changed during gazetteer import");
      }

      const countsByKind = await tx`
        SELECT kind, count(*)::int AS total,
               count(*) FILTER (WHERE selectable)::int AS selectable,
               count(boundary)::int AS with_boundary,
               count(geoname_id)::int AS with_geoname
        FROM search_locations
        WHERE active
        GROUP BY kind
        ORDER BY kind
      `;
      const aliasesBySource = await tx`
        SELECT source, count(*)::int AS total
        FROM search_aliases
        GROUP BY source
        ORDER BY source
      `;
      const [placesCheck] = await tx`
        SELECT count(*)::int AS total, count(location_id)::int AS linked FROM places
      `;

      return {
        codabLocalitiesUpserted,
        codabBeirutQuartersUpserted,
        legacyAreasEnriched,
        curatedNeighborhoodsUpserted,
        osmHoodsMerged,
        aliasesInserted,
        placesBackfilled: placesBackfilled.length,
        countsByKind,
        aliasesBySource,
        placesCheck,
      };
    });

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
