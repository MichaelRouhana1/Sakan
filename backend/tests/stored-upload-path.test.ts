import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { storedUploadPath } from "../src/lib/stored-upload-path.js";
import { publicUrlForUpload } from "../src/modules/listings/photos.storage.js";

test("an uploaded photo is stored as a relative /uploads path", () => {
  const stored = publicUrlForUpload(
    "http://192.168.10.249:3001/uploads/listings/7f7a15e1-214f-4f3e-b152-5855e8b23356.jpg",
  );
  assert.equal(
    stored,
    "/uploads/listings/7f7a15e1-214f-4f3e-b152-5855e8b23356.jpg",
  );
  assert.equal(stored.includes("192.168"), false);
  assert.equal(storedUploadPath(`http://192.168.10.249:3001${stored}`), stored);
  assert.equal(
    storedUploadPath("https://bat-rotary-pmid-car.trycloudflare.com" + stored),
    stored,
  );
  assert.equal(storedUploadPath(stored), stored);
});

test("stored upload paths leave external URLs alone", () => {
  const external = "https://example.com/photo.jpg";
  const catalogue = "https://meu.edu.lb/wp-content/uploads/2026/07/Tuition-Master-2026-2027-.pdf";
  assert.equal(storedUploadPath(external), external);
  assert.equal(storedUploadPath(catalogue), catalogue);
  assert.equal(
    storedUploadPath("http://192.168.10.249:3001/uploads/../secret"),
    "http://192.168.10.249:3001/uploads/../secret",
  );
});
