import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildWhatsAppListingMessage,
  buildWhatsAppListingUrl,
  listingAllowsWhatsApp,
} from "../lib/whatsapp.ts";

test("the prefill ends with the availability question and the listing link", () => {
  const base = { listingTitle: "Bliss Street Studio", listingId: "room/1" };
  const text = buildWhatsAppListingMessage(base);
  assert.equal(text, "Hi! I'm interested in the Bliss Street Studio.\n\nIs it still available?\nhttps://studently.app/listing/room%2F1");
  const url = new URL(buildWhatsAppListingUrl({ ...base, phone: "+961 71 123 456" }));
  assert.equal(url.searchParams.get("text"), text);
});

test("pending listings allow contact and rented listings hide it", () => {
  assert.equal(listingAllowsWhatsApp("pending"), true);
  assert.equal(listingAllowsWhatsApp("available"), true);
  assert.equal(listingAllowsWhatsApp("rented"), false);
});
