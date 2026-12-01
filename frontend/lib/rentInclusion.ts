/** Billing lines for the USD rent. Wi-Fi’s off state stays “ask”, matching the listing today. */

const WIFI_INCLUDED = "Wi\u2011Fi included";
const WIFI_ASK = "Ask about Wi\u2011Fi";

export type RentInclusionInput = {
  generatorIncluded?: boolean | null;
  waterBillIncluded?: boolean | null;
  wifiIncluded?: boolean | null;
  cookingGasIncluded?: boolean | null;
  buildingFeesIncluded?: boolean | null;
  parkingIncludedInRent?: boolean | null;
  amenities?: readonly string[] | null;
  infrastructure?: {
    internet?: {
      wifiIncluded?: boolean | null;
      hasFiber?: boolean | null;
      speedMbps?: number | null;
    } | null;
  } | null;
};

export type UtilityBillingStatus = "included" | "separate" | null;

export type InternetUtilityDisplay = {
  label: string;
  hasInternetSet: boolean;
  billing: UtilityBillingStatus;
};

export type UtilityOtherCostItem = {
  key: "cookingGas" | "buildingFees" | "parking";
  label: string;
  included: boolean;
};

export type ListingUtilityBilling = {
  generator: boolean;
  water: boolean;
  internet: InternetUtilityDisplay;
  otherCosts: UtilityOtherCostItem[];
};

export type RentInclusionLine = {
  key: "generator" | "water" | "wifi" | "cookingGas" | "buildingFees" | "parking";
  included: boolean;
  /** Listing detail line. */
  detail: string;
  /** WhatsApp plain line. */
  whatsapp: string;
};

function on(value: boolean | null | undefined): boolean {
  return value === true;
}

function billingLine(
  key: RentInclusionLine["key"],
  label: string,
  included: boolean,
  separate: "billed separately" | "extra",
): RentInclusionLine {
  const name = label.toLowerCase();
  return {
    key,
    included,
    detail: included ? `${label} included` : separate === "extra" ? `${label} extra` : `${label} billed separately`,
    whatsapp: included ? `${name}: included` : `${name}: ${separate}`,
  };
}

export function rentInclusionLines(
  input: RentInclusionInput | null | undefined,
): RentInclusionLine[] {
  const src = input ?? {};
  const lines: RentInclusionLine[] = [
    billingLine("generator", "Generator fee", on(src.generatorIncluded), "billed separately"),
    billingLine("water", "Water bill", on(src.waterBillIncluded), "billed separately"),
    {
      key: "wifi",
      included: on(src.wifiIncluded),
      detail: on(src.wifiIncluded) ? WIFI_INCLUDED : WIFI_ASK,
      whatsapp: on(src.wifiIncluded) ? "wifi: included" : "wifi: ask",
    },
    billingLine("cookingGas", "Cooking gas", on(src.cookingGasIncluded), "billed separately"),
    billingLine("buildingFees", "Building fees", on(src.buildingFeesIncluded), "billed separately"),
  ];
  if ((src.amenities ?? []).includes("parking")) {
    lines.push(
      billingLine("parking", "Parking", on(src.parkingIncludedInRent), "extra"),
    );
  }
  return lines;
}

export function formatWhatsAppInclusionLines(
  input: RentInclusionInput | null | undefined,
): string {
  return rentInclusionLines(input)
    .map((line) => line.whatsapp)
    .join("\n");
}

/**
 * Resolves internet headline + billing tag without contradicting a configured
 * connection (e.g. Fiber 100 Mbps never falls back to "Ask about Wi-Fi").
 */
export function resolveListingInternet(
  input: RentInclusionInput | null | undefined,
): InternetUtilityDisplay {
  const src = input ?? {};
  const internet = src.infrastructure?.internet;
  const hasFiber = internet?.hasFiber === true;
  const speedMbps =
    typeof internet?.speedMbps === "number" && Number.isFinite(internet.speedMbps) && internet.speedMbps > 0
      ? internet.speedMbps
      : null;
  const rawWifi =
    typeof src.wifiIncluded === "boolean"
      ? src.wifiIncluded
      : typeof internet?.wifiIncluded === "boolean"
        ? internet.wifiIncluded
        : null;

  if (hasFiber) {
    return {
      label: speedMbps ? `Fiber ${speedMbps} Mbps` : "Fiber",
      hasInternetSet: true,
      billing: rawWifi === true ? "included" : rawWifi === false ? "separate" : null,
    };
  }

  if (rawWifi === true) {
    return {
      label: "Wi\u2011Fi",
      hasInternetSet: true,
      billing: "included",
    };
  }

  return {
    label: WIFI_ASK,
    hasInternetSet: false,
    billing: null,
  };
}

/** Structured per-column and other-cost billing states for the utilities section. */
export function resolveListingUtilityBilling(
  input: RentInclusionInput | null | undefined,
): ListingUtilityBilling {
  const src = input ?? {};
  const otherCosts: UtilityOtherCostItem[] = [
    { key: "cookingGas", label: "Cooking gas", included: on(src.cookingGasIncluded) },
    { key: "buildingFees", label: "Building fees", included: on(src.buildingFeesIncluded) },
  ];
  if ((src.amenities ?? []).includes("parking")) {
    otherCosts.push({
      key: "parking",
      label: "Parking",
      included: on(src.parkingIncludedInRent),
    });
  }
  return {
    generator: on(src.generatorIncluded),
    water: on(src.waterBillIncluded),
    internet: resolveListingInternet(src),
    otherCosts,
  };
}
