/**
 * Static marketing content — Amber homepage layout, Studently product truth.
 */

import type { Ionicons } from "@expo/vector-icons";
import {
  ACADEMIC_CATALOG,
  CAMPUS_CATALOG,
  LOCATION_COVERAGE,
  formatFloorPlus,
} from "@/constants/campusCatalogStats";

export const SEARCH_HINTS = ["Area", "University", "Landmark"] as const;

export type PopularSearch =
  | { label: string; kind: "area"; areas: readonly [string, ...string[]] }
  | {
      label: string;
      kind: "university";
      universitySlugs: readonly [string, ...string[]];
    };

/** Hero shortcuts — same browse params as city tiles / autocomplete (not free-text `q`). */
export const POPULAR_SEARCHES: readonly PopularSearch[] = [
  { label: "Achrafieh", kind: "area", areas: ["Achrafieh"] },
  { label: "Hamra", kind: "area", areas: ["Hamra"] },
  { label: "AUB", kind: "university", universitySlugs: ["aub"] },
  { label: "Mar Mikhael", kind: "area", areas: ["Mar Mikhael"] },
  { label: "Jounieh", kind: "area", areas: ["Jounieh"] },
  { label: "LAU", kind: "university", universitySlugs: ["lau-beirut"] },
];

export function popularSearchBrowseParams(item: PopularSearch): {
  areas?: string[];
  universitySlugs?: string[];
} {
  if (item.kind === "area") return { areas: [...item.areas] };
  return { universitySlugs: [...item.universitySlugs] };
}

export const HERO = {
  /** Short emotional line — Amber's "Home away from home" slot */
  title: "Student foyers in Lebanon",
  subtitle:
    "Find a room, foyer, or shared flat near campus. See solar, ishtirak, and water before you WhatsApp the poster.",
  chips: [
    { id: "utilities", label: "Solar, ishtirak & water", icon: "flash-outline" as const },
    { id: "whatsapp", label: "WhatsApp the poster", icon: "logo-whatsapp" as const },
    { id: "campus", label: "Walk time to campus", icon: "school-outline" as const },
  ],
  searchPlaceholder: "Search by area, university, or landmark",
  heroImage:
    "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1800&q=80",
} as const;

export type HomeTickerItem = {
  id: string;
  label: string;
  icon: string;
  selected?: boolean;
};

/** Campus ticker under the web hero — catalog facts + coming-soon tools. */
export function buildCampusTicker(counts?: {
  universities?: number;
  campuses?: number;
  selectableLocations?: number;
}): HomeTickerItem[] {
  const universities = counts?.universities ?? CAMPUS_CATALOG.universities;
  const campuses = counts?.campuses ?? CAMPUS_CATALOG.campuses;
  const selectableLocations =
    counts?.selectableLocations ?? LOCATION_COVERAGE.selectableLocations;
  return [
    {
      id: "launch",
      label: "COMING SOON! 1 MONTH TO LAUNCH",
      icon: "rocket-outline",
      selected: true,
    },
    {
      id: "unis",
      label: `${universities} universities`,
      icon: "school-outline",
    },
    {
      id: "campuses",
      label: `${campuses} campuses`,
      icon: "school-outline",
    },
    {
      id: "areas",
      label: `${formatFloorPlus(selectableLocations)} areas`,
      icon: "map-outline",
    },
    {
      id: "tuition",
      label: `Tuition calculator ${ACADEMIC_CATALOG.tuitionYear}`,
      icon: "calculator-outline",
    },
    {
      id: "credit",
      label: "Per-credit prices in USD",
      icon: "cash-outline",
    },
    {
      id: "programs",
      label: `${ACADEMIC_CATALOG.programs} programs`,
      icon: "library-outline",
    },
    {
      id: "faculties",
      label: `${ACADEMIC_CATALOG.faculties} faculties`,
      icon: "albums-outline",
    },
    {
      id: "calendar",
      label: "Academic calendar",
      icon: "calendar-outline",
    },
    {
      id: "benefits",
      label: "Student benefits",
      icon: "gift-outline",
    },
    {
      id: "cost",
      label: "Study cost + housing",
      icon: "home-outline",
    },
    {
      id: "compare",
      label: "Compare majors",
      icon: "swap-horizontal-outline",
    },
    {
      id: "ects",
      label: "US credits & ECTS",
      icon: "school-outline",
    },
  ];
}

export const CAMPUS_TICKER: HomeTickerItem[] = buildCampusTicker();

export type HomeStat = {
  id: string;
  value: string;
  body: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Set when the stat points at a live tool — renders as a link. */
  href?: string;
};

/** Insights strip — Amber order: immediately under hero (beds / unis / cities + trust) */
export function buildHomeStats(counts?: {
  universities?: number;
  campuses?: number;
  selectableLocations?: number;
  districts?: number;
  governorates?: number;
}): HomeStat[] {
  const universities = counts?.universities ?? CAMPUS_CATALOG.universities;
  const campuses = counts?.campuses ?? CAMPUS_CATALOG.campuses;
  const selectableLocations =
    counts?.selectableLocations ?? LOCATION_COVERAGE.selectableLocations;
  const districts = counts?.districts ?? LOCATION_COVERAGE.districts;
  const governorates = counts?.governorates ?? LOCATION_COVERAGE.governorates;
  return [
    {
      id: "listings",
      value: "Live listings",
      body: "Rooms, foyers, and shared flats for students — priced in USD.",
      icon: "home-outline",
    },
    {
      id: "unis",
      value: `${campuses} campuses`,
      body: `${universities} private universities. Sort by walk to AUB, LAU, USJ, and every other gate we list.`,
      icon: "school-outline",
    },
    {
      id: "areas",
      value: `${formatFloorPlus(selectableLocations)} towns & areas`,
      body: `Across all ${districts} districts in ${governorates} governorates.`,
      icon: "map-outline",
    },
    {
      id: "benefits",
      value: "Student benefits",
      body: "Verified discounts on software, food, transport, and telecom — plus campus-only partner offers.",
      icon: "gift-outline",
      href: "/campus/benefits",
    },
  ];
}

export const STATS: HomeStat[] = buildHomeStats();

export type AreaRegion = {
  id: string;
  label: string;
  areas: { name: string; image: string }[];
};

/** Home discover pills — Areas (top pin counts) / Unis (nearby pins). */
export const HOME_DISCOVER_TABS = [
  { id: "areas" as const, label: "Areas" },
  { id: "unis" as const, label: "Unis" },
];

export type HomeDiscoverTabId = (typeof HOME_DISCOVER_TABS)[number]["id"];

/** Fallback tile when an area has pins but no curated photo. */
export const AREA_TILE_FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1444723121867-7a241cacace9?auto=format&fit=crop&w=480&q=75";

export const AREA_REGIONS: AreaRegion[] = [
  {
    id: "beirut",
    label: "Beirut",
    areas: [
      {
        name: "Achrafieh",
        image:
          "https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Hamra",
        image:
          "https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Mar Mikhael",
        image:
          "https://images.unsplash.com/photo-1466442929976-97f336a657be?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Gemmayzeh",
        image:
          "https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Ras Beirut",
        image:
          "https://images.unsplash.com/photo-1467269204594-9661b134dd2b?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Verdun",
        image:
          "https://images.unsplash.com/photo-1493246507139-91e8fad9978e?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Badaro",
        image:
          "https://images.unsplash.com/photo-1444723121867-7a241cacace9?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Furn El Chebbak",
        image:
          "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Tariq El Jdide",
        image:
          "https://images.unsplash.com/photo-1534430480872-3498386e7856?auto=format&fit=crop&w=480&q=75",
      },
    ],
  },
  {
    id: "coast",
    label: "Coast & hills",
    areas: [
      {
        name: "Jounieh",
        image:
          "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=480&q=80",
      },
      {
        name: "Byblos",
        image:
          "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Dbayeh",
        image:
          "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Broummana",
        image:
          "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Antelias",
        image:
          "https://images.unsplash.com/photo-1523906834658-6e24ef2386f9?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Jnah",
        image:
          "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Kaslik",
        image:
          "https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?auto=format&fit=crop&w=480&q=80",
      },
      {
        name: "Zouk Mosbeh",
        image:
          "https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=480&q=80",
      },
      {
        name: "Aley",
        image:
          "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Bhamdoun",
        image:
          "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=480&q=80",
      },
    ],
  },
  {
    id: "cities",
    label: "Cities",
    areas: [
      {
        name: "Tripoli",
        image:
          "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=480&q=80",
      },
      {
        name: "Saida",
        image:
          "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=480&q=80",
      },
      {
        name: "Zahle",
        image:
          "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=480&q=80",
      },
      {
        name: "Tyre",
        image:
          "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=480&q=75",
      },
      {
        name: "Nabatieh",
        image:
          "https://images.unsplash.com/photo-1444723121867-7a241cacace9?auto=format&fit=crop&w=480&q=80",
      },
      {
        name: "Baalbek",
        image:
          "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=480&q=75",
      },
    ],
  },
];

/** Flat area → tile image map (from curated REGION photos). */
export const AREA_TILE_IMAGES: Record<string, string> = Object.fromEntries(
  AREA_REGIONS.flatMap((r) => r.areas.map((a) => [a.name, a.image])),
);

export function areaTileImage(name: string): string {
  return AREA_TILE_IMAGES[name] ?? AREA_TILE_FALLBACK_IMAGE;
}

export type DemoListing = {
  id: string;
  title: string;
  area: string;
  priceUsd: number;
  tag?: string;
  utilities: string[];
  images: string[];
};

export const DEMO_LISTINGS: DemoListing[] = [
  {
    id: "1",
    title: "Sunny 1BR near Sassine",
    area: "Achrafieh",
    priceUsd: 850,
    tag: "Solar",
    utilities: ["Solar", "Wi‑Fi", "Elevator"],
    images: [
      "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=600&q=70",
      "https://images.unsplash.com/photo-1560448204-e02f11c3be0e?auto=format&fit=crop&w=600&q=70",
    ],
  },
  {
    id: "2",
    title: "Private room · shared flat",
    area: "Hamra",
    priceUsd: 420,
    tag: "Students",
    utilities: ["Ishtirak", "Wi‑Fi"],
    images: [
      "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=600&q=70",
      "https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=600&q=70",
    ],
  },
  {
    id: "3",
    title: "Studio with sea breeze",
    area: "Ras Beirut",
    priceUsd: 700,
    utilities: ["Generator", "Tank water"],
    images: [
      "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=600&q=70",
    ],
  },
  {
    id: "4",
    title: "Quiet 2BR · family building",
    area: "Verdun",
    priceUsd: 1100,
    tag: "24/7 elevator",
    utilities: ["Solar", "Well water", "Elevator"],
    images: [
      "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=600&q=70",
    ],
  },
  {
    id: "5",
    title: "New studio near campus road",
    area: "Jounieh",
    priceUsd: 550,
    utilities: ["Ishtirak", "Wi‑Fi UPS"],
    images: [
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=70",
    ],
  },
  {
    id: "6",
    title: "Shared dorm bed · furnished",
    area: "Mar Mikhael",
    priceUsd: 280,
    tag: "Students only",
    utilities: ["Wi‑Fi", "Generator"],
    images: [
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=600&q=70",
    ],
  },
];

export const RAIL_PILLS = [
  "Achrafieh",
  "Hamra",
  "Mar Mikhael",
  "Ras Beirut",
  "Verdun",
  "Jounieh",
  "Byblos",
  "Tripoli",
] as const;

export const TESTIMONIALS = [
  {
    id: "1",
    quote:
      "Found a room near AUB in two days. Utility badges saved me from a place with bad ishtirak.",
    name: "Maya K.",
    place: "Hamra",
  },
  {
    id: "2",
    quote:
      "As a landlord I listed once and got WhatsApp messages the same evening. Simple.",
    name: "Rami S.",
    place: "Achrafieh",
  },
  {
    id: "3",
    quote:
      "University hub mode is what I needed — sorted by distance to LAU Byblos.",
    name: "Nour H.",
    place: "Jounieh",
  },
] as const;

export const VALUE_PROPS = [
  {
    id: "whatsapp",
    title: "WhatsApp in one tap",
    body: "Open a pre-filled chat with the poster. Studently is the bridge — deals stay between you.",
    icon: "logo-whatsapp" as const,
  },
  {
    id: "utilities",
    title: "Lebanese utility truth",
    body: "Solar, ishtirak, water, Wi‑Fi UPS, elevators — badges renters actually filter on.",
    icon: "flash-outline" as const,
  },
  {
    id: "campus",
    title: "University proximity",
    body: "Flip to campus mode and rank listings by distance to the gate you care about.",
    icon: "school-outline" as const,
  },
  {
    id: "report",
    title: "Report what is off",
    body: "Flag fake posts, wrong utilities, or already-rented places so the feed stays usable.",
    icon: "flag-outline" as const,
  },
] as const;

export const PROMO_CARDS: {
  id: string;
  title: string;
  body: string;
  cta: string;
  tone: "deep" | "warm";
  action: "browse" | "list";
}[] = [
  {
    id: "browse",
    title: "Browse near campus",
    body: `Pick among ${CAMPUS_CATALOG.universities} universities and ${CAMPUS_CATALOG.campuses} campuses, then sort by distance to the gate.`,
    cta: "Open university hub",
    tone: "deep",
    action: "browse",
  },
];

export const STEPS = [
  {
    n: "1",
    title: "Discover",
    body: "Browse by neighborhood or university. Save the ones worth a second look.",
  },
  {
    n: "2",
    title: "Message",
    body: "Tap WhatsApp with a ready-made intro. Clarify rent, utilities, and viewing.",
  },
  {
    n: "3",
    title: "Move forward",
    body: "Agree offline. Studently does not hold deposits or write leases.",
  },
] as const;

export const DIRECTORY_AREAS = [
  "Achrafieh",
  "Hamra",
  "Mar Mikhael",
  "Gemmayzeh",
  "Ras Beirut",
  "Verdun",
  "Badaro",
  "Jounieh",
  "Byblos",
  "Tripoli",
  "Saida",
  "Zahle",
  "Broummana",
  "Dbayeh",
  "Antelias",
  "Tyre",
] as const;

export const DIRECTORY_UNIS = [
  "AUB",
  "LAU Beirut",
  "LAU Jbeil",
  "USJ",
  "LU",
  "NDU",
  "USEK",
  "BAU",
] as const;
