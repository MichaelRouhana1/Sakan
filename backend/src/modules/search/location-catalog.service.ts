import { sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { ValidationError } from '../../lib/errors.js';
import { searchRows, type SearchExecutor } from './search-db.js';

export type SelectableLocationRecord = {
  id: string;
  slug: string;
  kind: string;
  canonicalArea: string;
  nameEn: string;
  nameAr: string;
  cityName: string;
  districtName: string;
  lat: number | null;
  lng: number | null;
};

type CatalogCache = {
  revision: string;
  byLowerCanonical: Map<string, SelectableLocationRecord>;
};

export class LocationCatalogService {
  private cache: CatalogCache | null = null;

  constructor(private readonly database: SearchExecutor = db) {}

  private async load(executor: SearchExecutor = this.database): Promise<Map<string, SelectableLocationRecord>> {
    const [state] = await searchRows<{ revision: string }>(
      executor,
      sql`SELECT revision::text FROM search_catalog_state WHERE singleton`,
    );
    const revision = state?.revision ?? '0';
    if (executor === this.database && this.cache && this.cache.revision === revision) {
      return this.cache.byLowerCanonical;
    }

    const rows = await searchRows<SelectableLocationRecord>(
      executor,
      sql`
        SELECT
          l.id,
          l.slug::text AS slug,
          l.kind::text AS kind,
          l.canonical_area::text AS "canonicalArea",
          l.name_en AS "nameEn",
          l.name_ar AS "nameAr",
          COALESCE(parent.name_en, dist.name_en, l.district_en, l.name_en) AS "cityName",
          COALESCE(dist.name_en, l.district_en, l.name_en) AS "districtName",
          l.lat,
          l.lng
        FROM search_locations l
        LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
        LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
        WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
      `,
    );

    const byLowerCanonical = new Map<string, SelectableLocationRecord>();
    for (const row of rows) {
      byLowerCanonical.set(row.canonicalArea.toLowerCase(), {
        ...row,
        lat: row.lat != null ? Number(row.lat) : null,
        lng: row.lng != null ? Number(row.lng) : null,
      });
    }

    if (executor === this.database) {
      this.cache = { revision, byLowerCanonical };
    }
    return byLowerCanonical;
  }

  async resolveSelectableLocation(
    areaInput: string,
    executor?: SearchExecutor,
  ): Promise<SelectableLocationRecord | null> {
    const trimmed = areaInput.trim();
    if (!trimmed) return null;
    const map = await this.load(executor);
    return map.get(trimmed.toLowerCase()) ?? null;
  }

  async assertSelectableArea(
    areaInput: string,
    executor?: SearchExecutor,
  ): Promise<SelectableLocationRecord> {
    const match = await this.resolveSelectableLocation(areaInput, executor);
    if (!match) {
      throw new ValidationError('Unknown area');
    }
    return match;
  }
}

export const locationCatalogService = new LocationCatalogService();
