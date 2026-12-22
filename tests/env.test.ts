import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env-schema";

const core = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  DATABASE_URL: "postgres://u:p@host/db",
  DATABASE_URL_UNPOOLED: "postgres://u:p@host/db",
  NEON_AUTH_BASE_URL: "https://auth.example.test",
  NEON_AUTH_COOKIE_SECRET: "x".repeat(32),
  VERIFY_MN_MODE: "mock",
};

const production = {
  ...core,
  VERCEL_ENV: "production",
  VERIFY_MN_MODE: "live",
  VERIFY_MN_API_KEY: "vrf_test",
  VERIFY_MN_CALLBACK_SECRET: "secret",
  CRON_SECRET: "c".repeat(32),
  NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/x",
  NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY: "k",
  IMAGEKIT_PRIVATE_KEY: "k",
  OPENAI_API_KEY: "k",
  NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY: "k",
  FINGERPRINT_SECRET_API_KEY: "k",
  RESEND_API_KEY: "re_x",
  EMAIL_FROM: "Maison <a@example.test>",
  ADMIN_ALERT_EMAIL: "admin@example.com",
};

describe("parseEnv", () => {
  it("хөгжүүлэлтэд зөвхөн үндсэн утгаар ажиллана, туг унтраалттай", () => {
    const env = parseEnv({ ...core, OPENAI_API_KEY: "" });
    expect(env.EBARIMT_ENABLED).toBe(false);
    expect(env.OPENAI_API_KEY).toBeUndefined();
  });

  it("бүрэн production тохиргоог хүлээн авна", () => {
    expect(parseEnv(production).VERIFY_MN_MODE).toBe("live");
  });

  it("production-д mock горимыг татгалзана", () => {
    expect(() => parseEnv({ ...production, VERIFY_MN_MODE: "mock" })).toThrow(/mock горим/);
  });

  it("production-д mock stylist-ийг татгалзаж, хөгжүүлэлтэд зөвшөөрнө", () => {
    expect(() => parseEnv({ ...production, STYLIST_MODE: "mock" })).toThrow(/STYLIST_MODE/);
    expect(parseEnv({ ...core, STYLIST_MODE: "mock" }).STYLIST_MODE).toBe("mock");
    expect(parseEnv(core).STYLIST_MODE).toBe("live");
  });

  it("DEMO_MODE: production-д mock төлбөр, дутуу интеграцийг зөвшөөрнө", () => {
    const noMode = { ...core, VERIFY_MN_MODE: undefined };
    const env = parseEnv({ ...noMode, NETLIFY_CONTEXT: "production", DEMO_MODE: "true" });
    expect(env).toMatchObject({ DEMO_MODE: true, VERIFY_MN_MODE: "mock", DEPLOY_ENV: "production" });
    expect(() => parseEnv({ ...core, NETLIFY_CONTEXT: "production", DEMO_MODE: "false" })).toThrow(/mock горим/);
    expect(() => parseEnv(noMode)).toThrow(/VERIFY_MN_MODE/);
  });

  it("DEMO_MODE бодит төлбөртэй хамт ажиллахгүй", () => {
    expect(() => parseEnv({ ...production, DEMO_MODE: "true" })).toThrow(/DEMO_MODE/);
  });

  it("live горимд Verify.MN түлхүүр шаардана", () => {
    expect(() => parseEnv({ ...core, VERIFY_MN_MODE: "live" })).toThrow(/VERIFY_MN_API_KEY/);
  });

  it("алдааны мессежид утга гарахгүй", () => {
    let message = "";
    try {
      parseEnv({ ...core, VERIFY_MN_API_KEY: "sk_hush_value" });
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toContain("VERIFY_MN_API_KEY");
    expect(message).not.toContain("hush");
  });
});
