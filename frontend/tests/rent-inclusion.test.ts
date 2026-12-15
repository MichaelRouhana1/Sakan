import assert from "node:assert/strict";
import { test } from "node:test";
import { nextParkingIncludedInRent } from "../features/listings/create/parkingIncluded.ts";
import {
  rentInclusionLines,
  resolveListingInternet,
  resolveListingUtilityBilling,
} from "../lib/rentInclusion.ts";
import { buildWhatsAppListingMessage } from "../lib/whatsapp.ts";

const included = {
  generatorIncluded: true,
  waterBillIncluded: true,
  wifiIncluded: true,
  cookingGasIncluded: true,
  buildingFeesIncluded: true,
  parkingIncludedInRent: true,
  amenities: ["parking"],
};

const separate = {
  generatorIncluded: false,
  waterBillIncluded: false,
  wifiIncluded: false,
  cookingGasIncluded: false,
  buildingFeesIncluded: false,
  parkingIncludedInRent: false,
  amenities: ["parking"],
};

test("detail lines say included when true and ask or separate when false", () => {
  const on = rentInclusionLines(included).map((line) => line.detail);
  assert.deepEqual(on, [
    "Generator fee included",
    "Water bill included",
    "Wi\u2011Fi included",
    "Cooking gas included",
    "Building fees included",
    "Parking included",
  ]);

  const off = rentInclusionLines(separate).map((line) => line.detail);
  assert.deepEqual(off, [
    "Generator fee billed separately",
    "Water bill billed separately",
    "Ask about Wi\u2011Fi",
    "Cooking gas billed separately",
    "Building fees billed separately",
    "Parking extra",
  ]);

  const unset = rentInclusionLines({});
  assert.equal(unset.some((line) => line.key === "parking"), false);
  assert.equal(unset.every((line) => line.included === false), true);
  assert.equal(unset.find((line) => line.key === "wifi")?.detail, "Ask about Wi\u2011Fi");
});

test("billing details stay out of the WhatsApp message", () => {
  for (const fees of [included, separate]) {
    const message = buildWhatsAppListingMessage({ ...fees, listingTitle: "Bliss Street Studio", listingId: "bliss" });
    assert.doesNotMatch(message, /generator|water bill|wifi|cooking gas|building fees|parking/i);
  }
});

test("parking amenity defaults included in rent only when it turns on", () => {
  assert.equal(
    nextParkingIncludedInRent({
      previousAmenities: [],
      nextAmenities: ["parking"],
      previousIncluded: false,
    }),
    true,
  );
  assert.equal(
    nextParkingIncludedInRent({
      previousAmenities: ["parking"],
      nextAmenities: ["parking"],
      previousIncluded: false,
    }),
    false,
  );
  assert.equal(
    nextParkingIncludedInRent({
      previousAmenities: ["parking"],
      nextAmenities: [],
      previousIncluded: true,
    }),
    false,
  );
  assert.equal(
    nextParkingIncludedInRent({
      previousAmenities: [],
      nextAmenities: ["parking"],
      previousIncluded: false,
      explicit: false,
    }),
    false,
  );
});

test("resolveListingInternet never contradicts a configured fiber connection", () => {
  assert.deepEqual(
    resolveListingInternet({
      wifiIncluded: true,
      infrastructure: { internet: { hasFiber: true, speedMbps: 100 } },
    }),
    { label: "Fiber 100 Mbps", hasInternetSet: true, billing: "included" },
  );

  assert.deepEqual(
    resolveListingInternet({
      wifiIncluded: false,
      infrastructure: { internet: { hasFiber: true, speedMbps: 100 } },
    }),
    { label: "Fiber 100 Mbps", hasInternetSet: true, billing: "separate" },
  );

  assert.deepEqual(
    resolveListingInternet({
      infrastructure: { internet: { hasFiber: true, speedMbps: 100 } },
    }),
    { label: "Fiber 100 Mbps", hasInternetSet: true, billing: null },
  );

  assert.deepEqual(
    resolveListingInternet({
      wifiIncluded: true,
      infrastructure: { internet: { hasFiber: false, speedMbps: 100 } },
    }),
    { label: "Wi\u2011Fi", hasInternetSet: true, billing: "included" },
  );

  assert.deepEqual(
    resolveListingInternet({
      wifiIncluded: false,
      infrastructure: { internet: { hasFiber: false, speedMbps: 100 } },
    }),
    { label: "Ask about Wi\u2011Fi", hasInternetSet: false, billing: null },
  );
});

test("resolveListingUtilityBilling maps column tags and other costs cleanly", () => {
  const billing = resolveListingUtilityBilling({
    generatorIncluded: true,
    waterBillIncluded: false,
    wifiIncluded: false,
    cookingGasIncluded: false,
    buildingFeesIncluded: true,
    infrastructure: { internet: { hasFiber: true, speedMbps: 100 } },
  });
  assert.equal(billing.generator, true);
  assert.equal(billing.water, false);
  assert.deepEqual(billing.internet, {
    label: "Fiber 100 Mbps",
    hasInternetSet: true,
    billing: "separate",
  });
  assert.deepEqual(billing.otherCosts, [
    { key: "cookingGas", label: "Cooking gas", included: false },
    { key: "buildingFees", label: "Building fees", included: true },
  ]);

  const withParking = resolveListingUtilityBilling({
    ...separate,
    parkingIncludedInRent: true,
  });
  assert.deepEqual(withParking.otherCosts, [
    { key: "cookingGas", label: "Cooking gas", included: false },
    { key: "buildingFees", label: "Building fees", included: false },
    { key: "parking", label: "Parking", included: true },
  ]);
});
