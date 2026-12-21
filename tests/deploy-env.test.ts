import { describe, expect, it } from "vitest";
import { deployEnv } from "@/lib/deploy-env";
import { parseEnv } from "@/lib/env-schema";

const base = {
  NEXT_PUBLIC_APP_URL: "https://shop.example.mn",
  DATABASE_URL: "postgresql://u:p@h/db",
  DATABASE_URL_UNPOOLED: "postgresql://u:p@h/db",
  NEON_AUTH_BASE_URL: "https://auth.example.mn",
  NEON_AUTH_COOKIE_SECRET: "x".repeat(32),
  VERIFY_MN_MODE: "mock",
};

describe("deployEnv", () => {
  it("Netlify-ийн context-ыг орчин болгоно; танихгүй бол production", () => {
    expect(deployEnv(undefined, "production")).toBe("production");
    expect(deployEnv(undefined, "deploy-preview")).toBe("preview");
    expect(deployEnv(undefined, "branch-deploy")).toBe("preview");
    expect(deployEnv(undefined, "dev")).toBe("development");
    expect(deployEnv(undefined, "something-new")).toBe("production");
  });

  it("Vercel болон локал орчин хэвээр", () => {
    expect(deployEnv("production", "")).toBe("production");
    expect(deployEnv("preview", undefined)).toBe("preview");
    expect(deployEnv(undefined, "")).toBeUndefined();
  });

  it("Netlify production дээр mock горим хориотой, preview дээр зөвшөөрнө", () => {
    expect(() => parseEnv({ ...base, NETLIFY_CONTEXT: "production" })).toThrow("mock горим production-д хориотой");
    expect(parseEnv({ ...base, NETLIFY_CONTEXT: "deploy-preview" }).DEPLOY_ENV).toBe("preview");
  });
});
