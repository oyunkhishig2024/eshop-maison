import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("migration", () => {
  it("neon_auth schema-г үүсгэхгүй, өөрчлөхгүй (зөвхөн FK reference)", () => {
    for (const file of readdirSync("drizzle").filter((f) => f.endsWith(".sql"))) {
      const sql = readFileSync(`drizzle/${file}`, "utf8");
      expect(sql, file).not.toMatch(/(CREATE|ALTER|DROP)\s+(TABLE|SCHEMA|TYPE|INDEX)[^;(]*?\s"neon_auth"/i);
    }
  });
});
