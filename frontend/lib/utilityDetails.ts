import { formatWindowsSummary } from "@/lib/electricityCuts";
import { STATE_POWER_AR } from "@/lib/electricityFacts";
import type {
  ElectricityStatus,
  HotWater,
  PowerSource,
  WaterSource,
  WaterStatus,
} from "@/types/listing";

export type UtilityDetailItem = {
  label: string;
  value: string;
};

export type UtilityDetailsInput = {
  electricity?: ElectricityStatus | null;
  powerSources?: readonly PowerSource[] | null;
  electricityCutWindows?: readonly { start: string; end: string }[] | null;
  electricityHoursOn?: number | null;
  generatorAmperes?: number | null;
  water?: WaterStatus | null;
  waterSources?: readonly WaterSource[] | null;
  hotWater?: HotWater | null;
  routerUps?: boolean | null;
  infrastructure?: {
    electricity?: {
      status?: ElectricityStatus | null;
      generatorSpecs?: string | null;
      hoursOn?: number | null;
      windows?: readonly { start: string; end: string }[] | null;
    } | null;
    water?: {
      status?: WaterStatus | null;
      notes?: string | null;
    } | null;
    internet?: {
      routerUpsHours?: number | null;
    } | null;
  } | null;
};

export type ListingUtilityDetails = {
  electricity: UtilityDetailItem[];
  water: UtilityDetailItem[];
  internet: UtilityDetailItem[];
};

const POWER_SOURCE_NAMES: Record<PowerSource, string> = {
  state_power: `State (${STATE_POWER_AR})`,
  generator: "Generator",
  solar: "Solar",
};

const WATER_SOURCE_NAMES: Record<WaterSource, string> = {
  state_water: "State water (مي الدولة)",
  salty_water: "Salty water (well)",
  tank_delivery: "Tank delivery (citerne)",
};

/**
 * Secondary technical specs tucked into each utility column's info popover so
 * the primary grid stays crisp and non-redundant.
 */
export function resolveListingUtilityDetails(
  input: UtilityDetailsInput | null | undefined,
): ListingUtilityDetails {
  const src = input ?? {};
  const elecStatus = src.infrastructure?.electricity?.status ?? src.electricity;
  const electricity: UtilityDetailItem[] = [];

  if (elecStatus === "scheduled_cuts") {
    const windows =
      src.electricityCutWindows?.length
        ? src.electricityCutWindows
        : (src.infrastructure?.electricity?.windows ?? []);
    const summary = formatWindowsSummary([...windows]);
    if (summary) {
      electricity.push({
        label: "Cut schedule",
        value: summary.replace(/^Cuts\s+/i, ""),
      });
    }
    const hours = src.electricityHoursOn ?? src.infrastructure?.electricity?.hoursOn ?? null;
    if (hours != null) {
      electricity.push({
        label: "Daily power",
        value: `${hours}/24 hours with power`,
      });
    }
    if (!electricity.length && src.infrastructure?.electricity?.generatorSpecs?.trim()) {
      electricity.push({
        label: "Details",
        value: src.infrastructure.electricity.generatorSpecs.trim(),
      });
    }
  } else {
    const specs = src.infrastructure?.electricity?.generatorSpecs?.trim() || null;
    if (specs) {
      electricity.push({ label: "Setup", value: specs });
    }
    if (
      src.generatorAmperes != null &&
      src.generatorAmperes > 0 &&
      !(specs && /\b\d+\s*a(mp)?s?\b/i.test(specs))
    ) {
      electricity.push({
        label: "Capacity",
        value: `${src.generatorAmperes}A`,
      });
    }
  }

  const powerSources = src.powerSources ?? [];
  const redundantSingleGenerator =
    elecStatus === "generator_24_7" &&
    powerSources.length === 1 &&
    powerSources[0] === "generator";
  const redundantSingleSolar =
    elecStatus === "solar" &&
    powerSources.length === 1 &&
    powerSources[0] === "solar";
  if (powerSources.length > 0 && !redundantSingleGenerator && !redundantSingleSolar) {
    electricity.push({
      label: powerSources.length > 1 ? "Sources" : "Source",
      value: powerSources.map((s) => POWER_SOURCE_NAMES[s] ?? s).join(" + "),
    });
  }

  const water: UtilityDetailItem[] = [];
  const waterNotes = src.infrastructure?.water?.notes?.trim() || null;
  if (waterNotes) {
    water.push({ label: "Supply", value: waterNotes });
  }
  const waterSources = src.waterSources ?? [];
  const waterStatus = src.infrastructure?.water?.status ?? src.water;
  const redundantSingleStateWater =
    waterStatus === "state_well_24_7" &&
    waterSources.length === 1 &&
    waterSources[0] === "state_water";
  const redundantSingleTank =
    waterStatus === "tank_delivery" &&
    waterSources.length === 1 &&
    waterSources[0] === "tank_delivery";
  if (waterSources.length > 0 && !redundantSingleStateWater && !redundantSingleTank) {
    water.push({
      label: waterSources.length > 1 ? "Sources" : "Source",
      value: waterSources.map((s) => WATER_SOURCE_NAMES[s] ?? s).join(" + "),
    });
  }
  if (src.hotWater === "always") {
    water.push({ label: "Hot water", value: "Always (solar, gas, or generator)" });
  } else if (src.hotWater === "state_power") {
    water.push({ label: "Hot water", value: `Only with state power (${STATE_POWER_AR})` });
  } else if (src.hotWater === "none") {
    water.push({ label: "Hot water", value: "No hot water" });
  }

  const internet: UtilityDetailItem[] = [];
  const upsHours =
    src.infrastructure?.internet?.routerUpsHours ??
    (src.routerUps ? 8 : null);
  if (upsHours != null && upsHours > 0) {
    internet.push({
      label: "Router backup",
      value: `Router UPS ~${upsHours}h`,
    });
  }

  return { electricity, water, internet };
}
