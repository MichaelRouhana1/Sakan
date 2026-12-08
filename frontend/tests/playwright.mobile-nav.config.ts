import { defineConfig } from "@playwright/test";
import path from "node:path";

export default defineConfig({
  testDir: ".",
  testMatch: "mobile-glass-nav.spec.ts",
  outputDir: path.resolve(__dirname, "../.expo/browser-tests-mobile-nav"),
  tsconfig: "../tsconfig.json",
  timeout: 120000,
  workers: 1,
  use: {
    baseURL: process.env.STUDENTLY_TEST_URL ?? "http://localhost:8084",
    navigationTimeout: 90000,
    screenshot: "only-on-failure",
  },
});
