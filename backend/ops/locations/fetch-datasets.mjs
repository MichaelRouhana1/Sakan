import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";

const DATA_DIR = path.resolve(import.meta.dirname, "data");
const FORCE = process.argv.includes("--force");

const SOURCES = [
  {
    name: "HDX OCHA Lebanon COD-AB (GeoJSON)",
    url: "https://data.humdata.org/dataset/569beba7-bad7-4951-a19d-468a035461cd/resource/81ca0135-b5c9-46e0-a546-f0bdd6d7fd42/download/lbn_admin_boundaries.geojson.zip",
    zip: "lbn_admin_boundaries.geojson.zip",
    outDir: "codab",
    marker: "lbn_admin3.geojson",
  },
  {
    name: "GeoNames Lebanon Places (LB.zip)",
    url: "https://download.geonames.org/export/dump/LB.zip",
    zip: "LB.zip",
    outDir: "geonames_places",
    marker: "LB.txt",
  },
  {
    name: "GeoNames Lebanon Alternate Names (alternatenames/LB.zip)",
    url: "https://download.geonames.org/export/dump/alternatenames/LB.zip",
    zip: "LB_alt.zip",
    outDir: "geonames_alt",
    marker: "LB.txt",
  },
];

async function download(url, dest) {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(dest, buf);
}

function unzip(zipPath, destDir) {
  if (process.platform === "win32") {
    execFileSync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `$ProgressPreference='SilentlyContinue'; Expand-Archive -Force '${zipPath.replace(/'/g, "''")}' '${destDir.replace(/'/g, "''")}'`,
      ],
      { stdio: "inherit" },
    );
  } else {
    execFileSync("unzip", ["-o", zipPath, "-d", destDir], { stdio: "inherit" });
  }
}

await mkdir(DATA_DIR, { recursive: true });
for (const src of SOURCES) {
  const zipPath = path.join(DATA_DIR, src.zip);
  const outDir = path.join(DATA_DIR, src.outDir);
  const markerPath = path.join(outDir, src.marker);
  if (!FORCE && existsSync(markerPath)) {
    console.log(`[skip] ${src.name} already present`);
    continue;
  }
  await mkdir(outDir, { recursive: true });
  if (FORCE || !existsSync(zipPath)) {
    console.log(`[fetch] ${src.name}...`);
    await download(src.url, zipPath);
  }
  console.log(`[unzip] ${src.zip} -> ${src.outDir}/`);
  unzip(zipPath, outDir);
}
console.log("Datasets ready.");
