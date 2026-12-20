// Production-д гаргахын өмнөх env шалгалт: `npm run preflight`. .env-ийг (эсвэл орчны хувьсагчийг) уншина.
// Зөвхөн хувьсагчийн нэр, дүгнэлт хэвлэнэ; утга хэзээ ч хэвлэхгүй.
import { existsSync } from "node:fs";
import { parseEnv } from "../src/lib/env-schema.ts";
import { preflight } from "../src/lib/preflight.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const findings = preflight(process.env, parseEnv);
const icon = { error: "✗", warn: "!", info: "·" } as const;
for (const f of findings) console.log(`${icon[f.level]} ${f.message}`);
const errors = findings.filter((f) => f.level === "error").length;
console.log(errors ? `\nБэлэн биш: ${errors} алдаа.` : "\nEnv бэлэн (дээрх анхааруулгыг харна уу).");
process.exit(errors ? 1 : 0);
