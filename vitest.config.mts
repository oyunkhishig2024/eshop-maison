import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // "server-only" нь Next-ийн гадна import хийхэд алдаа шиддэг тул тестэд хоосон модуль.
  resolve: { alias: { "@": path("./src"), "server-only": path("./tests/stubs/server-only.ts") } },
  test: { include: ["tests/**/*.test.ts"], setupFiles: ["./tests/setup-local-db.ts"], testTimeout: 30_000, hookTimeout: 60_000, fileParallelism: false },
});
