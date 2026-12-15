import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../../backend/node_modules/esbuild/lib/main.js";

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `export { resolveMediaUrl } from "./lib/mediaUrl";`,
    resolveDir: frontend,
    loader: "ts",
  },
  absWorkingDir: frontend,
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  plugins: [
    {
      name: "stub-api",
      setup(build) {
        build.onResolve({ filter: /^@\/lib\/api$/ }, () => ({
          path: "api",
          namespace: "stub",
        }));
        build.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
          contents: 'export const API_BASE_URL = "https://api.test";',
          loader: "js",
        }));
      },
    },
  ],
});
const { resolveMediaUrl } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`
);

test("resolveMediaUrl rewrites any host when the path is /uploads/", () => {
  const path = "/uploads/listings/7f7a15e1-214f-4f3e-b152-5855e8b23356.jpg";
  assert.equal(resolveMediaUrl(path), `https://api.test${path}`);
  assert.equal(
    resolveMediaUrl(`http://192.168.10.249:3001${path}`),
    `https://api.test${path}`,
  );
  assert.equal(
    resolveMediaUrl(`https://bat-rotary-pmid-car.trycloudflare.com${path}`),
    `https://api.test${path}`,
  );
  assert.equal(
    resolveMediaUrl(`http://localhost:3001${path}?v=1`),
    `https://api.test${path}?v=1`,
  );
  assert.equal(
    resolveMediaUrl("https://images.example/photo.jpg"),
    "https://images.example/photo.jpg",
  );
  assert.equal(
    resolveMediaUrl("https://meu.edu.lb/wp-content/uploads/catalogue.pdf"),
    "https://meu.edu.lb/wp-content/uploads/catalogue.pdf",
  );
});
