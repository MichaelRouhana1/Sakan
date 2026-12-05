#!/usr/bin/env node
/**
 * Repeatable localhost security verification script for Studently API.
 * Usage:
 *   npm --prefix backend run security:check
 *   # optional env: API_BASE=http://localhost:3001
 *
 * Strictly targets localhost / 127.0.0.1 only. Creates temporary Clerk test
 * users (+clerk_test@studently.dev), verifies all security controls, and cleans
 * up all created Clerk users, sessions, DB rows, and uploaded files afterwards.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(__dirname, "..");
const API_BASE = (process.env.API_BASE ?? "http://localhost:3001").replace(/\/$/, "");
const DUMMY_UUID = "00000000-0000-4000-8000-000000000000";

{
  const parsed = new URL(API_BASE);
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) {
    throw new Error(`Refusing to run security-check against non-local host: ${parsed.hostname}`);
  }
}

function loadEnvFile(filePath) {
  const txt = fs.readFileSync(filePath, "utf8");
  const out = {};
  for (const line of txt.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const idx = t.indexOf("=");
    out[t.slice(0, idx).trim()] = t.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = loadEnvFile(path.join(BACKEND_DIR, ".env"));
const CLERK_SECRET = env.CLERK_SECRET_KEY;
if (!CLERK_SECRET || !CLERK_SECRET.startsWith("sk_test_")) {
  throw new Error("security-check requires a development Clerk sk_test_ key in backend/.env");
}

async function clerkReq(endpoint, opts = {}) {
  const res = await fetch(`https://api.clerk.com/v1${endpoint}`, {
    method: opts.method ?? "GET",
    headers: {
      Authorization: `Bearer ${CLERK_SECRET}`,
      "Content-Type": "application/json",
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new Error(`Clerk ${opts.method ?? "GET"} ${endpoint} -> ${res.status}: ${text.slice(0, 240)}`);
  }
  return json;
}

async function ensureClerkUser(email, firstName, lastName) {
  const existing = await clerkReq(`/users?email_address=${encodeURIComponent(email)}`);
  if (Array.isArray(existing) && existing.length > 0) {
    return { user: existing[0], created: false };
  }
  const user = await clerkReq("/users", {
    method: "POST",
    body: {
      email_address: [email],
      first_name: firstName,
      last_name: lastName,
      skip_password_requirement: true,
    },
  });
  return { user, created: true };
}

async function mintJwt(clerkUserId) {
  const session = await clerkReq("/sessions", {
    method: "POST",
    body: { user_id: clerkUserId },
  });
  const tok = await clerkReq(`/sessions/${session.id}/tokens`, {
    method: "POST",
    body: { expires_in_seconds: 600 },
  });
  return { jwt: tok.jwt, sessionId: session.id };
}

async function apiReqOn(baseUrl, method, urlPath, opts = {}) {
  const headers = { ...(opts.headers ?? {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let body;
  if (opts.formData) {
    body = opts.formData;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const t0 = performance.now();
  const res = await fetch(`${baseUrl}${urlPath}`, { method, headers, body });
  const ms = Math.round(performance.now() - t0);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return {
    status: res.status,
    ms,
    headers: Object.fromEntries(res.headers.entries()),
    json,
    text,
  };
}

function apiReq(method, urlPath, opts = {}) {
  return apiReqOn(API_BASE, method, urlPath, opts);
}

/**
 * Spawns an ephemeral Express server with TRUST_PROXY=1 & ADMIN_OPEN_IN_DEV=true
 * so we can test both loopback (open) and simulated non-loopback X-Forwarded-For
 * (blocked 401/403) requests against real HTTP routes.
 */
async function startProxyTestServer() {
  const inline = `
    import "dotenv/config";
    import http from "node:http";
    import { createApp } from "./src/app.ts";
    const app = createApp();
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      console.log("READY:" + addr.port);
    });
  `;
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", inline], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      ...env,
      NODE_ENV: "development",
      ADMIN_OPEN_IN_DEV: "true",
      TRUST_PROXY: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const port = await new Promise((resolve, reject) => {
    let stderr = "";
    let buf = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Proxy test server startup timed out. stderr=${stderr}`));
    }, 15000);
    child.stdout.on("data", (chunk) => {
      buf += chunk.toString();
      const m = buf.match(/READY:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(Number(m[1]));
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Proxy test server exited early (${code}). stderr=${stderr}`));
    });
  });

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    stop: () => {
      try {
        child.kill();
      } catch {}
    },
  };
}

/** Verifies production mode refuses startup when ADMIN_OPEN_IN_DEV=true AND ignores the flag in requireAdmin. */
function runProductionFlagCheck() {
  const inline = `
    import assert from "node:assert/strict";
    import http from "node:http";
    import { loadEnv } from "./src/config/env.ts";
    import { createApp } from "./src/app.ts";
    let refused = false;
    try {
      loadEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/studently_dev",
        CLERK_SECRET_KEY: "sk_live_example_valid_key_1234567890",
        ADMIN_OPEN_IN_DEV: "true",
      });
    } catch (e) {
      refused = /ADMIN_OPEN_IN_DEV=true is forbidden in production/.test(String(e));
    }
    assert.equal(refused, true, "loadEnv must refuse startup in production with ADMIN_OPEN_IN_DEV=true");
    process.env.NODE_ENV = "development";
    process.env.ADMIN_OPEN_IN_DEV = "true";
    const app = createApp();
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    try {
      process.env.NODE_ENV = "production";
      const access = await (await fetch("http://127.0.0.1:" + port + "/api/admin/access")).json();
      assert.equal(access.open, false, "production /api/admin/access must ignore ADMIN_OPEN_IN_DEV");
      const ov = await fetch("http://127.0.0.1:" + port + "/api/admin/overview");
      assert.equal(ov.status, 401, "production /api/admin/overview must return 401 signed out");
      console.log("PROD_CHECK_OK");
    } finally {
      server.close();
      process.exit(0);
    }
  `;
  const out = execFileSync(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "-e", inline],
    {
      cwd: BACKEND_DIR,
      env: { ...process.env, ...env },
      encoding: "utf8",
      timeout: 15000,
    },
  );
  return out.includes("PROD_CHECK_OK");
}

// Minimal valid image fixtures (binary headers)
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
  0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
  0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
  0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20,
  0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29,
  0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32,
  0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
  0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x09, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00,
  0x3f, 0x00, 0x7f, 0xff, 0xd9,
]);
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00,
  0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);
const VALID_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  0x56, 0x50, 0x38, 0x4c, 0x0d, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00,
  0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0x00,
]);

function buildValidLargeJpeg(targetBytes) {
  // Valid JPEG SOI/JFIF header + binary scan body + EOI marker (~7MB smartphone JPEG size)
  const head = VALID_JPEG.subarray(0, VALID_JPEG.length - 2);
  const tail = Buffer.from([0xff, 0xd9]);
  const padLen = Math.max(0, targetBytes - head.length - tail.length);
  const pad = Buffer.alloc(padLen, 0x2a);
  return Buffer.concat([head, pad, tail]);
}

function buildValidIphoneHeic() {
  // Valid ISO BMFF HEIC container (24-byte ftyp box + mdat payload)
  const ftyp = Buffer.alloc(24);
  ftyp.writeUInt32BE(24, 0);
  ftyp.write("ftypheic", 4, "ascii");
  ftyp.writeUInt32BE(0, 12);
  ftyp.write("mif1heic", 16, "ascii");
  const mdat = Buffer.alloc(1024, 0x11);
  mdat.writeUInt32BE(1024, 0);
  mdat.write("mdat", 4, "ascii");
  return Buffer.concat([ftyp, mdat]);
}

const RUN_TAG = Date.now().toString(36);
const STU_EMAIL = `sec-check-stu-${RUN_TAG}+clerk_test@studently.dev`;
const HOST_EMAIL = `sec-check-host-${RUN_TAG}+clerk_test@studently.dev`;
const uploadedFiles = [];
const createdClerkIds = [];
const createdSessions = [];
let failed = 0;
let passed = 0;

function check(label, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${label}${detail ? ` (${detail})` : ""}`);
  } else {
    failed += 1;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  const health = await apiReq("GET", "/health");
  assert.equal(health.status, 200, `API not healthy on ${API_BASE}`);

  const stu = await ensureClerkUser(STU_EMAIL, "Check", "Student");
  if (stu.created) createdClerkIds.push(stu.user.id);
  const host = await ensureClerkUser(HOST_EMAIL, "Check", "Landlord");
  if (host.created) createdClerkIds.push(host.user.id);
  const admList = await clerkReq(`/users?email_address=${encodeURIComponent("admin+clerk_test@studently.dev")}`);
  const admUser = admList[0];
  assert.ok(admUser, "admin+clerk_test@studently.dev must exist in Clerk dev instance");

  const stuSess = await mintJwt(stu.user.id);
  const hostSess = await mintJwt(host.user.id);
  const admSess = await mintJwt(admUser.id);
  createdSessions.push(stuSess.sessionId, hostSess.sessionId, admSess.sessionId);

  const tokens = {
    signedOut: null,
    student: stuSess.jwt,
    landlord: hostSess.jwt,
    admin: admSess.jwt,
  };

  const stuMe = await apiReq("GET", "/api/users/me", { token: tokens.student });
  const hostMe = await apiReq("PATCH", "/api/users/me/role", { token: tokens.landlord, body: { role: "poster" } });
  const admMe = await apiReq("GET", "/api/users/me", { token: tokens.admin });

  console.log("\n=== 1. /admin ACCESS CONTROL (DEV-OPEN LOCALHOST + NON-LOOPBACK + PROD REFUSAL) ===");
  check("GET /api/users/me computes isAdmin=false for student", stuMe.json?.data?.isAdmin === false);
  check("GET /api/users/me computes isAdmin=false for landlord", (await apiReq("GET", "/api/users/me", { token: tokens.landlord })).json?.data?.isAdmin === false);
  check("GET /api/users/me computes isAdmin=true for admin", admMe.json?.data?.isAdmin === true);

  const accessProbe = await apiReq("GET", "/api/admin/access");
  const isDevOpen = accessProbe.status === 200 && accessProbe.json?.open === true;
  check(
    "GET /api/admin/access returns valid { open: boolean }",
    accessProbe.status === 200 && typeof accessProbe.json?.open === "boolean",
    `open=${accessProbe.json?.open}`,
  );

  const adminRoutes = [
    ["GET", "/api/admin/overview"],
    ["GET", "/api/admin/transactions"],
    ["GET", "/api/admin/transactions/pending"],
    ["POST", `/api/admin/transactions/${DUMMY_UUID}/approve`, {}],
    ["POST", `/api/admin/transactions/${DUMMY_UUID}/reject`, {}],
    ["GET", "/api/admin/reports"],
    ["POST", `/api/admin/reports/listings/${DUMMY_UUID}/dismiss`, {}],
    ["GET", "/api/admin/listings"],
    ["GET", `/api/admin/listings/${DUMMY_UUID}/audit`],
    ["GET", `/api/admin/listings/${DUMMY_UUID}`],
    ["POST", `/api/admin/listings/${DUMMY_UUID}/archive`, {}],
    ["POST", `/api/admin/listings/${DUMMY_UUID}/remove`, {}],
    ["POST", `/api/admin/listings/${DUMMY_UUID}/restore`, {}],
    ["GET", "/api/admin/expiry-followups"],
    ["POST", `/api/admin/expiry-followups/${DUMMY_UUID}/contacted`, {}],
    ["GET", "/api/admin/users"],
    ["PATCH", `/api/admin/users/${DUMMY_UUID}/status`, {}],
    ["GET", "/api/admin/audit"],
    ["GET", "/api/admin/catalog"],
    ["GET", "/api/admin/institutions"],
    ["POST", "/api/admin/institutions", {}],
    ["PATCH", `/api/admin/institutions/${DUMMY_UUID}`, {}],
    ["POST", "/api/admin/campuses", {}],
    ["PATCH", `/api/admin/campuses/${DUMMY_UUID}`, {}],
    ["GET", "/api/admin/inventory/listings"],
    ["POST", "/api/admin/inventory/listings/bulk", {}],
    ["GET", `/api/admin/inventory/listings/${DUMMY_UUID}`],
    ["POST", `/api/admin/inventory/listings/${DUMMY_UUID}/actions`, {}],
  ];

  if (isDevOpen) {
    // Dev-open mode on localhost: signed-out GET admin reads return 200
    const devOpenGets = [
      "/api/admin/overview",
      "/api/admin/transactions",
      "/api/admin/transactions/pending",
      "/api/admin/reports",
      "/api/admin/listings",
      "/api/admin/expiry-followups",
      "/api/admin/users",
      "/api/admin/audit",
      "/api/admin/catalog",
      "/api/admin/institutions",
      "/api/admin/inventory/listings",
    ];
    for (const route of devOpenGets) {
      const r = await apiReq("GET", route);
      check(`Dev-open localhost signed-out GET ${route}`, r.status === 200, `status=${r.status}`);
    }

    // Non-loopback IP simulation (TRUST_PROXY=1 + X-Forwarded-For: 203.0.113.50) must block with 401/403
    const proxyServer = await startProxyTestServer();
    try {
      const localAccess = await apiReqOn(proxyServer.baseUrl, "GET", "/api/admin/access");
      const localOverview = await apiReqOn(proxyServer.baseUrl, "GET", "/api/admin/overview");
      const xffHeaders = { "X-Forwarded-For": "203.0.113.50" };
      const extAccess = await apiReqOn(proxyServer.baseUrl, "GET", "/api/admin/access", { headers: xffHeaders });
      check("Proxy test server loopback /api/admin/access -> open=true", localAccess.json?.open === true);
      check("Proxy test server loopback signed-out /api/admin/overview -> 200", localOverview.status === 200);
      check("Proxy test server non-loopback (X-Forwarded-For) /api/admin/access -> open=false", extAccess.json?.open === false);

      for (const [method, route, body] of adminRoutes) {
        const rOut = await apiReqOn(proxyServer.baseUrl, method, route, { headers: xffHeaders, body });
        const rStu = await apiReqOn(proxyServer.baseUrl, method, route, { headers: xffHeaders, token: tokens.student, body });
        const rHost = await apiReqOn(proxyServer.baseUrl, method, route, { headers: xffHeaders, token: tokens.landlord, body });
        const rAdm = await apiReqOn(proxyServer.baseUrl, method, route, { headers: xffHeaders, token: tokens.admin, body });
        const nonAdminBlocked = rOut.status === 401 && rStu.status === 403 && rHost.status === 403;
        const adminAllowed = rAdm.status !== 401 && rAdm.status !== 403 && rAdm.status !== 500;
        check(
          `Non-loopback ${method} ${route}`,
          nonAdminBlocked && adminAllowed,
          `out=${rOut.status} stu=${rStu.status} host=${rHost.status} adm=${rAdm.status}`,
        );
      }
    } finally {
      proxyServer.stop();
    }
  } else {
    for (const [method, route, body] of adminRoutes) {
      const rOut = await apiReq(method, route, { body });
      const rStu = await apiReq(method, route, { token: tokens.student, body });
      const rHost = await apiReq(method, route, { token: tokens.landlord, body });
      const rAdm = await apiReq(method, route, { token: tokens.admin, body });
      const nonAdminBlocked = rOut.status === 401 && rStu.status === 403 && rHost.status === 403;
      const adminAllowed = rAdm.status !== 401 && rAdm.status !== 403 && rAdm.status !== 500;
      check(
        `${method} ${route}`,
        nonAdminBlocked && adminAllowed,
        `out=${rOut.status} stu=${rStu.status} host=${rHost.status} adm=${rAdm.status}`,
      );
    }
  }

  check(
    "Production mode refuses boot with ADMIN_OPEN_IN_DEV=true and ignores flag at runtime",
    runProductionFlagCheck(),
  );

  console.log("\n=== 2. IDOR & LIST ISOLATION ===");
  const validForm = new FormData();
  validForm.append("photos", new Blob([VALID_JPEG], { type: "image/jpeg" }), "a.jpg");
  validForm.append("photos", new Blob([VALID_PNG], { type: "image/png" }), "b.png");
  validForm.append("photos", new Blob([VALID_WEBP], { type: "image/webp" }), "c.webp");
  const up = await apiReq("POST", "/api/listings/photos", { token: tokens.landlord, formData: validForm });
  const photoUrls = up.json?.data?.urls ?? [];
  for (const u of photoUrls) {
    const fn = u.split("/uploads/listings/")[1];
    if (fn) uploadedFiles.push(fn);
  }

  const listingBody = {
    spaceType: "entire_place",
    propertyType: "studio",
    monthlyRentUsd: 450,
    securityDepositUsd: 450,
    electricity: "solar",
    water: "state_well_24_7",
    wifiIncluded: true,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    maxOccupancy: 1,
    furnishingType: "furnished",
    floorNumber: 2,
    title: "SecCheck Studio Hamra Temporary",
    description: "Temporary automated security regression check listing.",
    contactName: "Check Host",
    contactNumbers: [{ country: "LB", national: "71123456", kind: "mobile", prefix: "71", subscriber: "123456", e164: "+96171123456", calls: true, whatsapp: true, primary: true }],
    area: "Hamra",
    locationWkt: "POINT(35.483 33.896)",
    photoUrls,
    publishNow: true,
  };
  const liveListing = (await apiReq("POST", "/api/listings", { token: tokens.landlord, body: listingBody })).json?.data;
  const draftListing = (await apiReq("POST", "/api/listings", { token: tokens.landlord, body: { ...listingBody, title: "SecCheck Private Draft Unit", publishNow: false } })).json?.data;

  const draftId = "22222222-2222-4222-8222-222222222222";
  await apiReq("POST", "/api/listings/creation-drafts", {
    token: tokens.landlord,
    body: {
      id: draftId,
      payload: {
        version: 2,
        place: { kind: "apartment", data: { area: "Hamra" }, photos: [] },
        contact: { contactName: "Check Host" },
        units: [{ id: "u1", data: { title: "Draft" }, finished: false }],
        position: { screen: "place-intro", unitId: "u1" },
        completedPlace: [],
        returnTo: null,
        reviewVisited: false,
      },
    },
  });

  const sched = (await apiReq("POST", "/api/schedules", {
    token: tokens.student,
    body: { termCode: `fall-${RUN_TAG.slice(-4)}`, label: "SecCheck Fall", startsOn: "2099-09-01", endsOn: "2100-01-31", setActive: true },
  })).json?.schedule;
  const course = (await apiReq("POST", `/api/schedules/${sched.id}/courses`, {
    token: tokens.student,
    body: { code: "SEC 101", name: "Private Course", meetings: [{ dayOfWeek: 1, startMinute: 540, endMinute: 600 }] },
  })).json?.course;

  const catalog = (await apiReq("GET", "/api/credits/catalog")).json?.data;
  const pack = catalog?.packs?.find((p) => p.enabled && p.amountUsdCents != null);
  const purchase = (await apiReq("POST", "/api/credits/purchase", {
    token: tokens.landlord,
    body: pack ? { packId: pack.id, catalogVersion: catalog.version, channel: "whish" } : { bundleType: "starter", channel: "whish" },
  })).json?.data;

  const idorChecks = [
    ["GET", `/api/listings/${draftListing.id}`, tokens.student, [404]],
    ["GET", `/api/listings/${draftListing.id}`, null, [404]],
    ["GET", `/api/listings/${draftListing.id}/similar`, null, [404]],
    ["GET", `/api/listings/${draftListing.id}/nearby`, null, [404]],
    ["GET", `/api/listings/${liveListing.id}/owner-edit`, tokens.student, [403, 404]],
    ["GET", `/api/listings/${liveListing.id}/inventory`, tokens.student, [403, 404]],
    ["GET", `/api/listings/${liveListing.id}/analytics`, tokens.student, [403, 404]],
    ["GET", `/api/listings/${liveListing.id}/expiry-decision`, tokens.student, [403, 404]],
    ["GET", `/api/listings/${liveListing.id}/auto-renew`, tokens.student, [403, 404]],
    ["PATCH", `/api/listings/${liveListing.id}/auto-renew`, tokens.student, [403, 404], { enabled: true }],
    ["PATCH", `/api/listings/${liveListing.id}/availability`, tokens.student, [403, 404], { availability: "rented" }],
    ["PATCH", `/api/listings/${liveListing.id}`, tokens.student, [403, 404], listingBody],
    ["POST", `/api/listings/${liveListing.id}/archive`, tokens.student, [403, 404]],
    ["DELETE", `/api/listings/${liveListing.id}`, tokens.student, [403, 404]],
    ["GET", `/api/listings/places/${liveListing.placeId}`, tokens.student, [403, 404]],
    ["PATCH", `/api/listings/places/${liveListing.placeId}/visibility`, tokens.student, [403, 404], { hidden: true }],
    ["GET", `/api/listings/creation-drafts/${draftId}`, tokens.student, [403, 404]],
    ["DELETE", `/api/listings/creation-drafts/${draftId}`, tokens.student, [403, 404, 409]],
    ["GET", `/api/promotions/listings/${liveListing.id}/options`, tokens.student, [403, 404]],
    ["GET", `/api/promotions/listings/${liveListing.id}`, tokens.student, [403, 404]],
    ["GET", `/api/schedules/${sched.id}`, tokens.landlord, [404]],
    ["PATCH", `/api/schedules/${sched.id}`, tokens.landlord, [404], { label: "Changed" }],
    ["DELETE", `/api/schedules/${sched.id}`, tokens.landlord, [404]],
    ["PATCH", `/api/schedules/${sched.id}/courses/${course.id}`, tokens.landlord, [404], { name: "Changed" }],
    ["DELETE", `/api/schedules/${sched.id}/courses/${course.id}`, tokens.landlord, [404]],
    ["GET", `/api/credits/${purchase.referenceId}`, tokens.student, [404]],
    ["POST", `/api/credits/${purchase.referenceId}/confirm`, tokens.student, [404]],
  ];

  // Owner can open, preview, and edit their OWN draft listing & creation draft
  const ownerDraftPreview = await apiReq("GET", `/api/listings/${draftListing.id}`, { token: tokens.landlord });
  const ownerDraftEdit = await apiReq("GET", `/api/listings/${draftListing.id}/owner-edit`, { token: tokens.landlord });
  const ownerCreationDraftRead = await apiReq("GET", `/api/listings/creation-drafts/${draftId}`, { token: tokens.landlord });
  const ownerCreationDraftSave = await apiReq("PUT", `/api/listings/creation-drafts/${draftId}`, {
    token: tokens.landlord,
    body: {
      revision: ownerCreationDraftRead.json?.data?.revision ?? 1,
      payload: {
        version: 2,
        place: { kind: "apartment", data: { area: "Hamra" }, photos: [] },
        contact: { contactName: "Check Host Updated" },
        units: [{ id: "u1", data: { title: "Draft Updated", photoUrls }, finished: false }],
        position: { screen: "photos", unitId: "u1" },
        completedPlace: [],
        returnTo: null,
        reviewVisited: false,
      },
    },
  });
  check("Owner can preview their own draft listing via GET /api/listings/:draftId", ownerDraftPreview.status === 200 && ownerDraftPreview.json?.data?.id === draftListing.id, `status=${ownerDraftPreview.status}`);
  check("Owner can open their own draft via GET /api/listings/:draftId/owner-edit", ownerDraftEdit.status === 200, `status=${ownerDraftEdit.status}`);
  check("Owner can read & save their own creation draft with photos", ownerCreationDraftRead.status === 200 && ownerCreationDraftSave.status === 200, `read=${ownerCreationDraftRead.status} save=${ownerCreationDraftSave.status}`);
  check("Live listing created end-to-end with uploaded photos is readable", (await apiReq("GET", `/api/listings/${liveListing.id}`)).status === 200);

  const idorResults = [];
  for (const [method, route, tok, expected, body] of idorChecks) {
    const r = await apiReq(method, route, { token: tok, body });
    idorResults.push({ method, route, status: r.status });
    check(`IDOR ${method} ${route}`, expected.includes(r.status), `status=${r.status}`);
  }

  console.log("\n=== 4. MASS ASSIGNMENT (.strict() SCHEMAS) ===");
  const maCases = [
    ["PATCH /api/users/me/role role=admin", "PATCH", "/api/users/me/role", { role: "admin" }],
    ["PATCH /api/users/me/role extra fields", "PATCH", "/api/users/me/role", { role: "renter", isAdmin: true, postCredits: 9999 }],
    ["PATCH /api/users/me/gender extra fields", "PATCH", "/api/users/me/gender", { gender: "male", isAdmin: true }],
    ["PATCH /api/users/me/notification-preferences extra", "PATCH", "/api/users/me/notification-preferences", { expiryEmailEnabled: true, isAdmin: true }],
    ["PATCH /api/users/me/identity extra", "PATCH", "/api/users/me/identity", { isAdmin: true, postCredits: 9999 }],
    ["PATCH /api/schedules/:id extra", "PATCH", `/api/schedules/${sched.id}`, { label: "Ok", userId: DUMMY_UUID }],
  ];
  for (const [label, method, route, body] of maCases) {
    const r = await apiReq(method, route, { token: tokens.student, body });
    check(label, r.status === 400, `status=${r.status}`);
  }

  console.log("\n=== 6. URL SCHEME VALIDATION ===");
  const badInst = await apiReq("POST", "/api/admin/institutions", {
    token: tokens.admin,
    body: { name: "Bad Scheme Uni", shortName: "BSU", slug: "bad-scheme-uni", website: "javascript:void(0)" },
  });
  check("Admin institution rejects non-http(s) website URL", badInst.status === 400, `status=${badInst.status}`);

  console.log("\n=== 7. UPLOAD MAGIC-BYTE VALIDATION & /uploads HEADERS ===");
  async function uploadProbe(filename, bytes, mime) {
    const fd = new FormData();
    fd.append("photos", new Blob([bytes], { type: mime }), filename);
    const r = await apiReq("POST", "/api/listings/photos", { token: tokens.landlord, formData: fd });
    for (const u of r.json?.data?.urls ?? []) {
      const fn = u.split("/uploads/listings/")[1];
      if (fn) uploadedFiles.push(fn);
    }
    return r;
  }
  const upBin = await uploadProbe("fake.jpg", Buffer.concat([Buffer.from([0x4d, 0x5a, 0x90, 0x00]), Buffer.alloc(64)]), "image/jpeg");
  const upHtml = await uploadProbe("page.jpg", Buffer.from("<!doctype html><html><body>test</body></html>"), "image/jpeg");
  const upSvg = await uploadProbe("vec.jpg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), "image/jpeg");
  const upPdf = await uploadProbe("doc.jpg", Buffer.from("%PDF-1.4\n1 0 obj\nendobj\n"), "image/jpeg");
  const upHuge = await uploadProbe("huge.jpg", Buffer.alloc(9 * 1024 * 1024, 0xff), "image/jpeg");
  const upOk = await uploadProbe("real.png", VALID_PNG, "image/png");
  const upLargeJpeg = await uploadProbe("phone-7mb.jpg", buildValidLargeJpeg(7 * 1024 * 1024), "image/jpeg");
  const upHeic = await uploadProbe("iphone.heic", buildValidIphoneHeic(), "image/heic");
  check("Reject disguised binary (.exe header) as .jpg", upBin.status === 400, `status=${upBin.status}`);
  check("Reject disguised HTML as .jpg", upHtml.status === 400, `status=${upHtml.status}`);
  check("Reject disguised SVG as .jpg", upSvg.status === 400, `status=${upSvg.status}`);
  check("Reject disguised PDF as .jpg", upPdf.status === 400, `status=${upPdf.status}`);
  check("Reject oversized >8MB file", upHuge.status === 400, `status=${upHuge.status}`);
  check("Accept genuine PNG magic bytes", upOk.status === 201, `status=${upOk.status}`);
  check("Accept real 7 MB smartphone JPEG", upLargeJpeg.status === 201, `status=${upLargeJpeg.status}`);
  check("Accept real iPhone HEIC container", upHeic.status === 201 && (upHeic.json?.data?.urls?.[0] ?? "").endsWith(".heic"), `status=${upHeic.status}`);

  if (upOk.json?.data?.urls?.[0]) {
    const rel = "/uploads/listings/" + upOk.json.data.urls[0].split("/uploads/listings/")[1];
    const fetched = await apiReq("GET", rel);
    check("/uploads serves X-Content-Type-Options: nosniff", fetched.headers["x-content-type-options"] === "nosniff");
    check("/uploads serves CSP default-src 'none'; sandbox", (fetched.headers["content-security-policy"] ?? "").includes("default-src 'none'"));
  }

  console.log("\n=== 9. SQL PARAMETERIZATION & INPUT VALIDATION ===");
  const sqli1 = await apiReq("GET", `/api/listings?sort=${encodeURIComponent("name;SELECT pg_sleep(5)")}`);
  const sqli2 = await apiReq("GET", `/api/listings/${encodeURIComponent("' OR 1=1--")}`);
  const sqli3 = await apiReq("GET", `/api/listings?q=${encodeURIComponent("' OR 1=1--")}`);
  const sqli4 = await apiReq("GET", `/api/admin/listings?q=${encodeURIComponent("' OR 1=1--")}`, { token: tokens.admin });
  check("Sort param allowlist rejects SQL clause", sqli1.status === 400 && sqli1.ms < 1000, `status=${sqli1.status} ms=${sqli1.ms}`);
  check("Invalid UUID param returns 400 (no 500/SQL leak)", sqli2.status === 400, `status=${sqli2.status}`);
  check("Search query parameterized safely", sqli3.status === 200 && sqli3.ms < 1500, `status=${sqli3.status} ms=${sqli3.ms}`);
  check("Admin listings search works safely (200)", sqli4.status === 200, `status=${sqli4.status}`);

  console.log("\n=== 5. RATE LIMITING (50 RAPID REQUESTS) ===");
  const benefits = (await apiReq("GET", "/api/benefits")).json?.data ?? [];
  const benId = benefits[0]?.id;
  if (benId) {
    const benCounts = {};
    for (let i = 0; i < 50; i += 1) {
      const r = await apiReq("GET", `/api/benefits/${benId}/redemption`, { token: tokens.student });
      benCounts[r.status] = (benCounts[r.status] ?? 0) + 1;
    }
    check("Benefit redemption rate-limited (429 triggered in 50 burst)", (benCounts[429] ?? 0) > 0, JSON.stringify(benCounts));
  }
  const credCounts = {};
  for (let i = 0; i < 50; i += 1) {
    const r = await apiReq("POST", "/api/credits/SKN-DEADBEEF/confirm", { token: tokens.student });
    credCounts[r.status] = (credCounts[r.status] ?? 0) + 1;
  }
  check("Credits confirm guesses rate-limited (429 triggered in 50 burst)", (credCounts[429] ?? 0) > 0, JSON.stringify(credCounts));

  const devCounts = {};
  for (let i = 0; i < 20; i += 1) {
    const r = await apiReq("POST", "/api/auth/dev-set-password", { body: { email: "not-valid-email", password: "bad" } });
    devCounts[r.status] = (devCounts[r.status] ?? 0) + 1;
  }
  check("Dev auth endpoint rate-limited (429 triggered in 20 burst)", (devCounts[429] ?? 0) > 0, JSON.stringify(devCounts));

  console.log("\n=== BONUS: CORS, NATIVE APP REQUESTS & SECURITY HEADERS ===");
  const evilCors = await apiReq("OPTIONS", "/api/listings", {
    headers: { Origin: "https://untrusted.example", "Access-Control-Request-Method": "POST" },
  });
  const okCors = await apiReq("GET", "/health", { headers: { Origin: "http://localhost:8081" } });
  const nativeIosReq = await apiReq("GET", "/api/users/me", {
    token: tokens.student,
    headers: { "User-Agent": "Studently/1.0 CFNetwork/1496.0.7 Darwin/23.5.0" },
  });
  const nativeAndroidReq = await apiReq("GET", "/api/listings", {
    headers: { "User-Agent": "Expo/1017817 okhttp/4.12.0" },
  });
  check("CORS blocks untrusted origin (no ACAO header)", !evilCors.headers["access-control-allow-origin"], `ACAO=${evilCors.headers["access-control-allow-origin"] ?? "none"}`);
  check("CORS allows configured localhost:8081 origin", okCors.headers["access-control-allow-origin"] === "http://localhost:8081");
  check("Native iOS app (no Origin header + CFNetwork UA) succeeds", nativeIosReq.status === 200 && !nativeIosReq.headers["access-control-allow-origin"], `status=${nativeIosReq.status}`);
  check("Native Android/Expo app (no Origin header + okhttp UA) succeeds", nativeAndroidReq.status === 200 && !nativeAndroidReq.headers["access-control-allow-origin"], `status=${nativeAndroidReq.status}`);
  check("X-Powered-By header disabled", !okCors.headers["x-powered-by"]);
  check("X-Content-Type-Options: nosniff set globally", okCors.headers["x-content-type-options"] === "nosniff");
  check("X-Frame-Options: DENY set globally", okCors.headers["x-frame-options"] === "DENY");
  check("Referrer-Policy set globally", Boolean(okCors.headers["referrer-policy"]));

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

async function cleanup() {
  for (const fn of uploadedFiles) {
    const p = path.join(BACKEND_DIR, "uploads/listings", fn);
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {}
  }
  for (const sid of createdSessions) {
    try {
      await clerkReq(`/sessions/${sid}/revoke`, { method: "POST" });
    } catch {}
  }
  for (const cid of createdClerkIds) {
    try {
      await clerkReq(`/users/${cid}`, { method: "DELETE" });
    } catch {}
  }
  const emails = `'${STU_EMAIL}','${HOST_EMAIL}'`;
  const sql = [
    `DELETE FROM listing_charge_ledger WHERE owner_id IN (SELECT id FROM users WHERE email IN (${emails}));`,
    `DELETE FROM listing_reports WHERE listing_id IN (SELECT id FROM listings WHERE poster_id IN (SELECT id FROM users WHERE email IN (${emails})));`,
    `DELETE FROM saved_listings WHERE user_id IN (SELECT id FROM users WHERE email IN (${emails}));`,
    `DELETE FROM credit_transactions WHERE user_id IN (SELECT id FROM users WHERE email IN (${emails}));`,
    `DELETE FROM creation_drafts WHERE owner_id IN (SELECT id FROM users WHERE email IN (${emails}));`,
    `DELETE FROM student_schedules WHERE user_id IN (SELECT id FROM users WHERE email IN (${emails}));`,
    `DELETE FROM listings WHERE poster_id IN (SELECT id FROM users WHERE email IN (${emails}));`,
    `DELETE FROM places WHERE owner_id IN (SELECT id FROM users WHERE email IN (${emails}));`,
    `DELETE FROM users WHERE email IN (${emails});`,
  ].join(" ");
  try {
    execFileSync("docker", ["exec", "sakan-git-db-1", "psql", "-U", "postgres", "-d", "studently_dev", "-c", sql], {
      stdio: "pipe",
    });
  } catch (e) {
    console.error("Cleanup warning:", e.stderr?.toString() ?? e.message);
  }
}

main()
  .catch((err) => {
    console.error("SECURITY CHECK ERROR:", err);
    process.exitCode = 1;
  })
  .finally(cleanup);
