import { MAX_MONTHLY_RENT_USD, MAX_SECURITY_DEPOSIT_USD, RENT_USD_MESSAGE, DEPOSIT_USD_MESSAGE } from "../../constants/listingPricing.js";
import { sharedFields } from './place-fields.js';
import { matcherQuerySchema } from "../search/matcher.schema.js";
import { z } from "zod";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import {
  MAX_LISTING_AREAS,
  MAX_UNIVERSITY_SLUGS,
} from "../../constants/listings.js";
import { resolveCutWindows } from "../../lib/electricityCuts.js";
import {
  canonicalE164,
  resolveContactNumbers,
} from "../../lib/lebanonPhone.js";

const photoUrlSchema = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value.startsWith("http://") ||
      value.startsWith("https://") ||
      value.startsWith("/uploads/"),
    "photoUrls must be absolute http(s) URLs or /uploads/ paths",
  );

/** Rough Lebanon bbox — rejects junk / overseas coordinates. */
const LEBANON_BBOX = {
  minLng: 35.05,
  maxLng: 36.65,
  minLat: 33.05,
  maxLat: 34.7,
};

function parsePointWkt(
  wkt: string,
): { lng: number; lat: number } | null {
  const match = wkt
    .trim()
    .match(/^POINT\((-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\)$/i);
  if (!match) return null;
  const lng = Number(match[1]);
  const lat = Number(match[2]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return { lng, lat };
}

const locationWktSchema = z
  .string()
  .regex(/^POINT\(-?\d+(\.\d+)?\s+-?\d+(\.\d+)?\)$/i, "Invalid WKT POINT")
  .refine((wkt) => {
    const point = parsePointWkt(wkt);
    if (!point) return false;
    return (
      point.lng >= LEBANON_BBOX.minLng &&
      point.lng <= LEBANON_BBOX.maxLng &&
      point.lat >= LEBANON_BBOX.minLat &&
      point.lat <= LEBANON_BBOX.maxLat
    );
  }, "locationWkt must be within Lebanon");

const amenitySlugSchema = z.string().min(1).max(48);
const highlightTagSchema = z.string().min(1).max(48);

const GENERATOR_AMP_VALUES = [5, 10, 15, 20] as const;

export const createListingFields = z.object({
  differentFields:z.array(z.string().refine(v=>v==='amenities'||v in sharedFields)).optional(),
  bathroomPrivacy:z.enum(['private','shared']).optional(),
  expectedPlaceUpdatedAt:z.string().datetime().optional(),
  spaceType: z.enum(["entire_place", "private_room", "shared_room"]),
  propertyType: z.enum(["apartment", "studio", "dormitory", "house"]),
  priceBasis: z
    .enum(["per_unit_month", "per_bed_month", "per_room_month"])
    .default("per_unit_month"),
  /** Optional; derived from spaceType + propertyType when omitted. */
  listingType: z
    .enum([
      "entire_apartment",
      "studio",
      "private_room",
      "shared_dorm_bed",
    ])
    .optional(),
  targetAudience: z
    .enum(["anyone", "students_only", "students_professionals"])
    .default("anyone"),
  genderRestriction: z
    .enum(["anyone", "boys_only", "girls_only"])
    .default("anyone"),
  monthlyRentUsd: z.coerce.number().int().min(1).max(MAX_MONTHLY_RENT_USD, RENT_USD_MESSAGE),
  securityDepositUsd: z.coerce.number().int().min(0).max(MAX_SECURITY_DEPOSIT_USD, DEPOSIT_USD_MESSAGE).default(0),
  leaseTerm: z
    .enum(["semester", "months_6", "months_9", "year", "flexible"])
    .default("flexible"),
  availableFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "availableFrom must be YYYY-MM-DD")
    .nullable()
    .optional(),
  paymentModality: z
    .enum(["monthly", "semester", "quarterly"])
    .default("monthly"),
  electricity: z.enum(["solar", "generator_24_7", "scheduled_cuts"]),
  powerSources: z.array(z.enum(["state_power", "generator", "solar"])).max(3).optional(),
  powerHours: z.enum(["always", "scheduled_cuts"]).nullable().optional(),
  electricityCutsStart: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24h)")
    .nullable()
    .optional(),
  electricityCutsEnd: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24h)")
    .nullable()
    .optional(),
  electricityHoursOn: z.coerce.number().int().min(0).max(24).nullable().optional(),
  electricityCutWindows: z
    .array(
      z.object({
        start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      }),
    )
    .max(6)
    .optional(),
  water: z.enum(["state_well_24_7", "tank_delivery"]),
  waterSources: z.array(z.enum(["state_water", "salty_water", "tank_delivery"])).max(3).optional(),
  hotWater: z.enum(["always", "state_power", "none"]).nullable().optional(),
  wifiIncluded: z.boolean().default(false),
  routerUps: z.boolean().default(false),
  elevator24_7: z.boolean().default(false),
  hasElevator: z.boolean().default(false),
  hasSolar: z.boolean().default(false),
  generatorAmperes: z.coerce
    .number()
    .int()
    .refine((n) => (GENERATOR_AMP_VALUES as readonly number[]).includes(n), {
      message: "generatorAmperes must be 5, 10, 15, or 20",
    })
    .nullable()
    .optional(),
  generatorIncluded: z.boolean().default(false),
  conciergeIncluded: z.boolean().default(false),
  cookingGasIncluded: z.boolean().default(false),
  waterBillIncluded: z.boolean().default(false),
  buildingFeesIncluded: z.boolean().default(false),
  parkingIncludedInRent: z.boolean().default(false),
  amenities: z.array(amenitySlugSchema).max(24).default([]),
  bedrooms: z.coerce.number().int().min(0).max(12),
  beds: z.coerce.number().int().min(1).max(20),
  bathrooms: z.coerce.number().min(0.5).max(10),
  maxOccupancy: z.coerce.number().int().min(1).max(20),
  furnishingType: z.enum(["furnished", "semi", "unfurnished"]),
  floorNumber: z.coerce.number().int().min(0).max(80),
  areaSqm: z.coerce.number().int().positive().nullable().optional(),
  smokingPolicy: z.enum(["inside", "balcony_only", "no"]).default("no"),
  petsPolicy: z.enum(["yes", "cats_only", "no"]).default("no"),
  guestsPolicy: z.enum(["yes", "no", "restricted"]).default("restricted"),
  quietHours: z.boolean().default(false),
  title: z.string().trim().min(10).max(60),
  description: z.string().trim().min(20).max(4000),
  highlightTags: z.array(highlightTagSchema).max(8).default([]),
  cardBadges: z
    .array(z.string().min(1).max(48))
    .max(32)
    .nullable()
    .optional(),
  listingPosterRole: z
    .enum(["landlord", "student_sublet", "agent"])
    .default("landlord"),
  contactName: z.string().trim().min(2).max(80),
  contactPhone: z.string().trim().min(8).max(32).optional(),
  whatsappNumber: z.string().trim().min(8).max(32).optional(),
  contactNumbers: z
    .array(
      z.object({
        country: z.string().regex(/^[A-Z]{2}$/).optional(),
        national: z.string().regex(/^\d{4,15}$/).optional(),
        kind: z.enum(["mobile", "landline"]).optional(),
        prefix: z.string().regex(/^(0[13456789]|7[01689]|81)$/).optional(),
        subscriber: z.string().regex(/^\d{6}$/).optional(),
        e164: z.string().regex(/^\+[1-9]\d{6,14}$/),
        calls: z.boolean(),
        whatsapp: z.boolean(),
        primary: z.boolean().optional(),
      }),
    )
    .max(4)
    .optional(),
  area: z.string().trim().min(1).max(128),
  landmark: z.string().max(256).optional(),
  addressLine: z.string().trim().max(256).optional(),
  buildingName: z.string().trim().max(128).optional(),
  primaryCampusId: z.string().uuid().nullable().optional(),
  /** WKT POINT(lng lat) — required; must be a real pin inside Lebanon */
  locationWkt: locationWktSchema,
  photoUrls: z.array(photoUrlSchema).min(3).max(15),
  photoCaptions: z.array(z.string().max(48)).max(15).optional(),
  publishNow: z.boolean().default(true),
});

export const createListingSchema = createListingFields.superRefine((data, ctx) => {
  if (
    data.electricity === "generator_24_7" ||
    data.electricity === "scheduled_cuts"
  ) {
    if (
      data.generatorAmperes == null ||
      !(GENERATOR_AMP_VALUES as readonly number[]).includes(
        data.generatorAmperes,
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["generatorAmperes"],
        message: "Select generator / ishtirak amps (5, 10, 15, or 20)",
      });
    }
  }
  if (
    data.electricity === "scheduled_cuts" &&
    resolveCutWindows(data).length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["electricityCutWindows"],
      message: "Add at least one cut period",
    });
  }
  const numbers = resolveContactNumbers(data);
  if (numbers.length === 0 && !data.contactPhone) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["contactNumbers"],
      message: "Add at least one phone number",
    });
  }
  for (const [i, n] of (data.contactNumbers ?? []).entries()) {
    const expected = canonicalE164(n);
    if (!expected || n.e164 !== expected) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contactNumbers", i, "e164"],
        message: "Enter a valid phone number",
      });
    }
    if ((n.kind === "landline" || parsePhoneNumberFromString(n.e164)?.getType() === "FIXED_LINE") && n.whatsapp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contactNumbers", i, "whatsapp"],
        message: "Landline cannot be WhatsApp",
      });
    }
    if (!n.calls && !n.whatsapp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contactNumbers", i],
        message: "Pick calls, WhatsApp, or both",
      });
    }
  }
}).transform((data) => {
  const withPower =
    data.electricity === "solar"
      ? { ...data, generatorAmperes: null }
      : data;
  const hasParking = withPower.amenities.includes("parking");
  const priceBasis =
    data.spaceType === "shared_room"
      ? ("per_bed_month" as const)
      : data.spaceType === "private_room"
        ? ("per_room_month" as const)
        : ("per_unit_month" as const);
  const sharedBeds = data.spaceType === "shared_room" ? Math.max(data.beds, 2) : data.beds;
  return {
    ...withPower,
    priceBasis,
    beds: sharedBeds,
    maxOccupancy: data.spaceType === "shared_room" ? sharedBeds : withPower.maxOccupancy,
    parkingIncludedInRent: hasParking
      ? withPower.parkingIncludedInRent
      : false,
  };
});

/** Shared editing validates only shared fields, never a representative unit's photos/copy. */
export const sharedDetailsSchema = createListingFields.pick({
  area:true,landmark:true,addressLine:true,buildingName:true,primaryCampusId:true,locationWkt:true,
  electricity:true,powerSources:true,powerHours:true,electricityCutsStart:true,electricityCutsEnd:true,electricityHoursOn:true,electricityCutWindows:true,
  water:true,waterSources:true,hotWater:true,wifiIncluded:true,routerUps:true,elevator24_7:true,hasElevator:true,hasSolar:true,generatorAmperes:true,generatorIncluded:true,
  conciergeIncluded:true,cookingGasIncluded:true,waterBillIncluded:true,buildingFeesIncluded:true,parkingIncludedInRent:true,
  amenities:true,smokingPolicy:true,petsPolicy:true,guestsPolicy:true,quietHours:true,targetAudience:true,
}).superRefine((data,ctx)=>{
  if(data.electricity!=='solar' && data.generatorAmperes==null)ctx.addIssue({code:'custom',path:['generatorAmperes'],message:'Select generator amps'});
  if(data.electricity==='scheduled_cuts' && resolveCutWindows(data).length===0)ctx.addIssue({code:'custom',path:['electricityCutWindows'],message:'Add a cut period'});
});

export const listingSortSchema = z.enum(["newest", "price_asc", "price_desc", "distance", "match"]).default("newest");

export type ListingSort = z.infer<typeof listingSortSchema>;

export const ELECTRICITY_VALUES = [
  "solar",
  "generator_24_7",
  "scheduled_cuts",
] as const;
export const WATER_VALUES = ["state_well_24_7", "tank_delivery"] as const;
export const LISTING_TYPE_VALUES = [
  "entire_apartment",
  "studio",
  "private_room",
  "shared_dorm_bed",
] as const;
/** Browse filter values only — `anyone` means no gender filter (omit param). */
export const GENDER_FILTER_VALUES = ["boys_only", "girls_only"] as const;

export type ElectricityFilter = (typeof ELECTRICITY_VALUES)[number];
export type WaterFilter = (typeof WATER_VALUES)[number];
export type ListingTypeFilter = (typeof LISTING_TYPE_VALUES)[number];
export type GenderFilter = (typeof GENDER_FILTER_VALUES)[number];

const ELECTRICITY_SET = new Set<string>(ELECTRICITY_VALUES);
const WATER_SET = new Set<string>(WATER_VALUES);
const LISTING_TYPE_SET = new Set<string>(LISTING_TYPE_VALUES);
const GENDER_FILTER_SET = new Set<string>(GENDER_FILTER_VALUES);

/** Property filters ANDed with area / campus browse queries. */
export type ListingPropertyFilters = {
  placeId?: string;
  electricity: ElectricityFilter[];
  water: WaterFilter[];
  /** When true, require wifi_included; when false, no wifi filter. */
  wifiIncluded: boolean;
  listingTypes: ListingTypeFilter[];
  minRentUsd: number | null;
  maxRentUsd: number | null;
  /** When true, require target_audience = students_only. */
  studentsOnly: boolean;
  /** Empty = any gender; otherwise gender_restriction IN (...). */
  genderRestrictions: GenderFilter[];
};

export const EMPTY_PROPERTY_FILTERS: ListingPropertyFilters = {
  electricity: [],
  water: [],
  wifiIncluded: false,
  listingTypes: [],
  minRentUsd: null,
  maxRentUsd: null,
  studentsOnly: false,
  genderRestrictions: [],
};

/**
 * Wire format (locked): comma-separated strings only from the client, e.g.
 *   ?areas=Hamra,Verdun&universitySlugs=aub,lau
 * Also accepts legacy singular `area` / `universitySlug` as one-item aliases.
 * Do not pass JS arrays to Axios — that produces areas[]= and fights this contract.
 */
export function parseCsvQueryParam(value: unknown): string[] {
  if (value == null || value === "") return [];
  const raw = Array.isArray(value) ? value.join(",") : String(value);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function parseEnumCsv<T extends string>(
  raw: string | undefined,
  allowed: Set<string>,
  field: string,
  ctx: z.RefinementCtx,
): T[] | typeof z.NEVER {
  const parts = parseCsvQueryParam(raw);
  if (parts.length === 0) return [] as T[];
  const unknown = parts.filter((p) => !allowed.has(p));
  if (unknown.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Unknown ${field}: ${unknown.join(", ")}`,
    });
    return z.NEVER;
  }
  return parts as T[];
}

function parseOptionalPositiveInt(
  raw: string | undefined,
  field: string,
  ctx: z.RefinementCtx,
): number | null | typeof z.NEVER {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `${field} must be a positive integer`,
    });
    return z.NEVER;
  }
  return n;
}

function parseOptionalTrueFlag(raw: string | undefined): boolean {
  if (raw == null || raw === "") return false;
  return raw === "true" || raw === "1";
}

export const listListingsQuerySchema = z
  .object({
    /** Comma-separated areas, e.g. "Hamra,Verdun". Prefer over legacy `area`. */
    areas: z.string().optional(),
    /** Legacy singular alias → one-item areas. */
    area: z.string().optional(),
    /** Comma-separated governorate ids, e.g. "gov:beirut,gov:north". */
    governorates: z.string().optional(),
    /** Comma-separated district ids, e.g. "dist:matn,dist:keserwan". */
    districts: z.string().optional(),
    /** Comma-separated campus slugs. Prefer over legacy `universitySlug`. */
    universitySlugs: z.string().optional(),
    /** Legacy singular alias → one-item universitySlugs. */
    universitySlug: z.string().optional(),
    /** Campus UUID — preferred over universitySlugs when both set. */
    campusId: z.string().optional(),
    /** Institution slug — browses all active campuses of that university. */
    institutionSlug: z.string().trim().max(80).optional(),
    city: z.string().trim().max(100).optional(),
    placeId: z.preprocess(value => value === '' ? undefined : value, z.string().uuid().optional()),
    /** Street or neighbourhood id from search suggestions; `kind` must match its prefix. */
    locationId: z.string().max(128).optional(),
    kind: z.enum(["street", "hood"]).optional(),
    /** Free-text match on title / description / area / landmark / address. */
    q: z.string().refine(value => [...value].length <= 128, 'q must be at most 128 characters').optional(),
    /** WGS84 pin for radius filter (requires lng). */
    lat: z.string().optional(),
    lng: z.string().optional(),
    /** Radius in km around campus or pin. Default 2 when geo active. */
    radiusKm: z.string().optional(),
    /** Global unit order, applied before pagination in every location mode. */
    sort: listingSortSchema,
    matcher: matcherQuerySchema,
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(24),
    view: z.enum(["list", "map"]).default("list"),
    status: z.enum(["draft", "active", "archived", "removed"]).optional(),
    /** Comma-separated electricity enums. */
    electricity: z.string().optional(),
    /** Comma-separated water enums. */
    water: z.string().optional(),
    /** Comma-separated listing type enums. */
    listingTypes: z.string().optional(),
    /** When "true" / "1", require wifi_included. */
    wifiIncluded: z.string().optional(),
    minRentUsd: z.string().optional(),
    maxRentUsd: z.string().optional(),
    /** When "true" / "1", require target_audience = students_only. */
    studentsOnly: z.string().optional(),
    /** Comma-separated gender_restriction filter values (boys_only, girls_only). */
    genderRestrictions: z.string().optional(),
  })
  .transform((raw, ctx) => {
    const areas = parseCsvQueryParam(raw.areas ?? raw.area);
    const governorates = parseCsvQueryParam(raw.governorates);
    const districts = parseCsvQueryParam(raw.districts);
    if (governorates.length > 8 || governorates.some(g => !/^gov:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(g))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "governorates must be valid governorate ids (e.g. gov:beirut)",
      });
      return z.NEVER;
    }
    if (districts.length > 26 || districts.some(d => !/^dist:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "districts must be valid district ids (e.g. dist:matn)",
      });
      return z.NEVER;
    }
    const universitySlugs = parseCsvQueryParam(
      raw.universitySlugs ?? raw.universitySlug,
    );
    const campusIdRaw =
      raw.campusId != null && raw.campusId.trim().length > 0
        ? raw.campusId.trim()
        : undefined;
    if (
      campusIdRaw &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        campusIdRaw,
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "campusId must be a UUID",
      });
      return z.NEVER;
    }
    const campusId = campusIdRaw;
    const q =
      raw.q != null && raw.q.trim().length > 0 ? raw.q.trim() : undefined;

    if (areas.length > MAX_LISTING_AREAS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `areas: max ${MAX_LISTING_AREAS} allowed`,
      });
      return z.NEVER;
    }
    if (universitySlugs.length > MAX_UNIVERSITY_SLUGS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `universitySlugs: max ${MAX_UNIVERSITY_SLUGS} allowed`,
      });
      return z.NEVER;
    }

    if (areas.some(a => [...a].length > 128)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Area names must be at most 128 characters',
      });
      return z.NEVER;
    }

    const electricity = parseEnumCsv<ElectricityFilter>(
      raw.electricity,
      ELECTRICITY_SET,
      "electricity",
      ctx,
    );
    if (electricity === z.NEVER) return z.NEVER;

    const water = parseEnumCsv<WaterFilter>(
      raw.water,
      WATER_SET,
      "water",
      ctx,
    );
    if (water === z.NEVER) return z.NEVER;

    const listingTypes = parseEnumCsv<ListingTypeFilter>(
      raw.listingTypes,
      LISTING_TYPE_SET,
      "listingTypes",
      ctx,
    );
    if (listingTypes === z.NEVER) return z.NEVER;

    const genderRestrictions = parseEnumCsv<GenderFilter>(
      raw.genderRestrictions,
      GENDER_FILTER_SET,
      "genderRestrictions",
      ctx,
    );
    if (genderRestrictions === z.NEVER) return z.NEVER;

    if (
      raw.wifiIncluded != null &&
      raw.wifiIncluded !== "" &&
      raw.wifiIncluded !== "true" &&
      raw.wifiIncluded !== "1" &&
      raw.wifiIncluded !== "false" &&
      raw.wifiIncluded !== "0"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "wifiIncluded must be true or false",
      });
      return z.NEVER;
    }
    if (
      raw.studentsOnly != null &&
      raw.studentsOnly !== "" &&
      raw.studentsOnly !== "true" &&
      raw.studentsOnly !== "1" &&
      raw.studentsOnly !== "false" &&
      raw.studentsOnly !== "0"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "studentsOnly must be true or false",
      });
      return z.NEVER;
    }

    const minRentUsd = parseOptionalPositiveInt(
      raw.minRentUsd,
      "minRentUsd",
      ctx,
    );
    if (minRentUsd === z.NEVER) return z.NEVER;
    const maxRentUsd = parseOptionalPositiveInt(
      raw.maxRentUsd,
      "maxRentUsd",
      ctx,
    );
    if (maxRentUsd === z.NEVER) return z.NEVER;

    if (
      minRentUsd != null &&
      maxRentUsd != null &&
      minRentUsd > maxRentUsd
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "minRentUsd must be ≤ maxRentUsd",
      });
      return z.NEVER;
    }

    let lat: number | null = null;
    let lng: number | null = null;
    if (raw.lat != null && raw.lat !== "") {
      const n = Number(raw.lat);
      if (!Number.isFinite(n) || n < -90 || n > 90) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "lat must be a number between -90 and 90",
        });
        return z.NEVER;
      }
      lat = n;
    }
    if (raw.lng != null && raw.lng !== "") {
      const n = Number(raw.lng);
      if (!Number.isFinite(n) || n < -180 || n > 180) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "lng must be a number between -180 and 180",
        });
        return z.NEVER;
      }
      lng = n;
    }
    if ((lat == null) !== (lng == null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "lat and lng must be provided together",
      });
      return z.NEVER;
    }

    let radiusKm: number | null = null;
    if (raw.radiusKm != null && raw.radiusKm !== "") {
      const n = Number(raw.radiusKm);
      if (!Number.isFinite(n) || n <= 0 || n > 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "radiusKm must be a positive number ≤ 100",
        });
        return z.NEVER;
      }
      radiusKm = n;
    }

    let institutionSlug: string | undefined;
    if (raw.institutionSlug) {
      const slug = raw.institutionSlug.trim().toLowerCase();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "institutionSlug must be a valid university slug",
        });
        return z.NEVER;
      }
      institutionSlug = slug;
    }

    let nearLocation: { id: string; kind: "street" | "hood" } | undefined;
    if (raw.locationId || raw.kind) {
      const id = raw.locationId?.trim() ?? "";
      if (!raw.kind || !new RegExp(`^${raw.kind}:[a-z0-9]+(?:-[a-z0-9]+)*$`).test(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "locationId and kind (street or hood) must be provided together and match",
        });
        return z.NEVER;
      }
      if (lat != null || campusId || institutionSlug || universitySlugs.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "locationId cannot be combined with lat/lng or campus filters",
        });
        return z.NEVER;
      }
      nearLocation = { id, kind: raw.kind };
    }

    return {
      areas,
      governorates,
      districts,
      city: raw.city || undefined,
      placeId: raw.placeId,
      nearLocation,
      universitySlugs,
      campusId,
      institutionSlug,
      q,
      lat,
      lng,
      radiusKm,
      sort: raw.sort,
      matcher: raw.matcher, page: raw.page, pageSize: raw.pageSize, view: raw.view,
      status: raw.status,
      electricity,
      water,
      listingTypes,
      wifiIncluded: parseOptionalTrueFlag(raw.wifiIncluded),
      minRentUsd,
      maxRentUsd,
      studentsOnly: parseOptionalTrueFlag(raw.studentsOnly),
      genderRestrictions,
    };
  });

/** Live edit body: same fields as create, without publishNow (never republishes). */
export const updateListingSchema = createListingSchema.transform(
  ({ publishNow: _publishNow, ...rest }) => rest,
);

export const setListingAvailabilitySchema = z
  .object({
    availability: z.enum(["available", "pending", "rented"]),
  })
  .strict();

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type SetListingAvailabilityInput = z.infer<
  typeof setListingAvailabilitySchema
>;
export type ListListingsQuery = z.infer<typeof listListingsQuerySchema>;

export type ListingPhotoDto = {
  id: string;
  url: string;
  sortOrder: number;
  caption: string | null;
};
