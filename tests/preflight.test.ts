import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env-schema";
import { preflight as run } from "@/lib/preflight";

const preflight = (src: Record<string, string | undefined>) => run(src, parseEnv);

const ready = {
  NEXT_PUBLIC_APP_URL: "https://maison.example.mn",
  DATABASE_URL: "postgresql://u:p@ep-a-pooler.region.aws.neon.tech/db",
  DATABASE_URL_UNPOOLED: "postgresql://u:p@ep-a.region.aws.neon.tech/db",
  NEON_AUTH_BASE_URL: "https://auth.example.mn",
  NEON_AUTH_COOKIE_SECRET: "x".repeat(32),
  VERIFY_MN_MODE: "live",
  VERIFY_MN_API_KEY: "vrf_secretvalue",
  VERIFY_MN_CALLBACK_SECRET: "cb-secret-value",
  CRON_SECRET: "c".repeat(16),
  NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/x",
  NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY: "pk",
  IMAGEKIT_PRIVATE_KEY: "sk",
  OPENAI_API_KEY: "sk-openai",
  NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY: "fp",
  FINGERPRINT_SECRET_API_KEY: "fs",
  RESEND_API_KEY: "re_123",
  EMAIL_FROM: "Maison <orders@maison.example.mn>",
  ADMIN_ALERT_EMAIL: "owner@example.mn",
};
const errors = (src: Record<string, string | undefined>) => preflight(src).filter((f) => f.level === "error");

describe("preflight", () => {
  it("бүрэн, зөв тохиргоо: алдаагүй", () => {
    expect(errors(ready)).toEqual([]);
  });

  it("mock горим, дутуу интеграцийг production гэж үзэж алдаа болгоно", () => {
    const bad = { ...ready, VERIFY_MN_MODE: "mock", STYLIST_MODE: "mock", RESEND_API_KEY: undefined, CRON_SECRET: undefined };
    const text = errors(bad).map((f) => f.message).join("\n");
    for (const name of ["VERIFY_MN_MODE", "STYLIST_MODE", "RESEND_API_KEY", "CRON_SECRET"]) expect(text).toContain(name);
  });

  it("DEMO_MODE бэлэн гэж тооцогдохгүй, дутууг нуухгүй", () => {
    const text = errors({ ...ready, DEMO_MODE: "true", RESEND_API_KEY: undefined }).map((f) => f.message).join("\n");
    for (const name of ["DEMO_MODE", "RESEND_API_KEY"]) expect(text).toContain(name);
  });

  it("localhost, http, жишээ EMAIL_FROM-ыг татгалзана", () => {
    expect(errors({ ...ready, NEXT_PUBLIC_APP_URL: "http://localhost:3000" }).map((f) => f.message).join()).toContain("NEXT_PUBLIC_APP_URL");
    expect(errors({ ...ready, EMAIL_FROM: "Maison <orders@yourdomain.mn>" }).map((f) => f.message).join()).toContain("EMAIL_FROM");
  });

  it("тест DB нь production DB-тэй ижил бол алдаа", () => {
    expect(errors({ ...ready, DATABASE_URL_TEST: ready.DATABASE_URL }).map((f) => f.message).join()).toContain("DATABASE_URL_TEST");
  });

  it("мессежэд нууц утга хэзээ ч орохгүй", () => {
    const all = JSON.stringify(preflight({ ...ready, VERIFY_MN_MODE: "mock", EMAIL_FROM: "bad-value-no-at", RESEND_API_KEY: "wrongprefix-SECRET123" }));
    for (const secret of ["vrf_secretvalue", "cb-secret-value", "sk-openai", "wrongprefix-SECRET123", "bad-value-no-at"]) expect(all).not.toContain(secret);
  });
});
