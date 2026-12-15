import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWhatsAppListingMessage, buildWhatsAppListingUrl } from "../lib/whatsapp.ts";
import { handoffWhatsApp } from "../lib/whatsappHandoff.ts";
import { openWhatsAppUrl } from "../lib/openWhatsAppUrl.web.ts";

const base = { listingTitle: "Bliss Street Studio", listingId: "bliss" };
const intro = "Hi! I'm interested in the Bliss Street Studio.";
const ending = "\n\nIs it still available?\nhttps://studently.app/listing/bliss";
const empty = intro + ending;

test("blank answers disappear and dates can stand alone", () => {
  assert.equal(buildWhatsAppListingMessage(base), empty);
  assert.equal(buildWhatsAppListingMessage({ ...base, answers: {} }), empty);
  assert.equal(buildWhatsAppListingMessage({ ...base, answers: { moveInDate: " \t ", household: "\n", rentAcceptance: " " } }), empty);
  assert.equal(buildWhatsAppListingMessage({ ...base, answers: { moveInDate: " 15 Dec 2026 " } }),
    intro + " I'd like to move in on 15 Dec 2026." + ending);
});

test("all answers survive WhatsApp URL encoding with simple punctuation", () => {
  const answers = { moveInDate: "15 Dec 2026", household: "2 students — ليلى & Zoë.", rentAcceptance: "That’s fine!\nDoes it include Wi-Fi + power #1 = 100%?" };
  const expected = intro + " I'd like to move in on 15 Dec 2026. It would be 2 students - ليلى & Zoë. That's fine!\nDoes it include Wi-Fi + power #1 = 100%?" + ending;
  const preview = buildWhatsAppListingMessage({ ...base, answers });
  assert.equal(preview, expected);
  const url = new URL(buildWhatsAppListingUrl({ ...base, answers, phone: "+961 (71) 123-456" }));
  assert.equal(url.pathname, "/96171123456");
  assert.equal(url.searchParams.get("text"), preview);
  assert.equal(url.searchParams.size, 1);
});

test("rent answer stands on its own without a label", () => {
  assert.equal(buildWhatsAppListingMessage({ ...base, answers: { rentAcceptance: " Is water included? " } }),
    intro + " Is water included?" + ending);
});

test("handoff runs immediately and records only after the platform accepts it", async () => {
  const events = [];
  let accept;
  const pending = handoffWhatsApp("https://wa.me/96171123456", "listing", (url) => {
    events.push(url);
    return new Promise((resolve) => { accept = resolve; });
  }, async (id) => { events.push(id); });
  assert.deepEqual(events, ["https://wa.me/96171123456"]);
  accept();
  await pending;
  assert.deepEqual(events, ["https://wa.me/96171123456", "listing"]);
});

test("failed native/browser handoffs do not record leads; analytics failures do not fail contact", async () => {
  let recorded = 0;
  await assert.rejects(handoffWhatsApp("url", "id", async () => { throw new Error("Cannot open"); }, async () => { recorded++; }));
  assert.equal(recorded, 0);
  for (const record of [async () => { throw new Error("offline"); }, () => { throw new Error("sync"); }, () => new Promise(() => {})]) {
    await handoffWhatsApp("url", "id", async () => {}, record);
  }
});

test("web adapter detects blocked windows and removes opener before navigating", async () => {
  const previousWindow = globalThis.window;
  try {
    globalThis.window = { open: () => null };
    await assert.rejects(openWhatsAppUrl("https://wa.me/96171123456"));
    const calls = [];
    const tab = { opener: "parent", location: { replace: (url) => { assert.equal(tab.opener, null); calls.push(url); } }, close: () => calls.push("close") };
    globalThis.window = { open: (...args) => { calls.push(args); return tab; } };
    const result = openWhatsAppUrl("https://wa.me/96171123456");
    assert.deepEqual(calls, [["about:blank", "_blank"], "https://wa.me/96171123456"]);
    await result;
    tab.location.replace = () => { throw new Error("navigation failed"); };
    await assert.rejects(openWhatsAppUrl("https://wa.me/96171123456"));
    assert.equal(calls.at(-1), "close");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
