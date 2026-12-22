import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

if (existsSync(".env")) process.loadEnvFile(".env");

// Stylist: OpenAI, Fingerprint-гүй mock горим (production-д хориотой). Build-ийг scripts/e2e.mjs мөн ингэж хийнэ.
process.env.STYLIST_MODE = "mock";
// Verify.MN: e2e хэзээ ч бодит API руу яваагүй байх ёстой (бодит мөнгө). .env-д live байсан ч mock.
process.env.VERIFY_MN_MODE = "mock";
process.env.SHOW_MOCK_AI = "true";

const PORT = Number(process.env.E2E_PORT ?? 3100); // 3100 занятай бол: E2E_PORT=3101

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // Суулгасан Chrome ашиглана: браузер татахгүй.
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure" },
  webServer: { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: false },
});
