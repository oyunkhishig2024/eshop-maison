import { z } from "zod";

const flag = z.enum(["true", "false"]).default("false").transform((v) => v === "true");
const text = z.string().min(1);

const shape = z.object({
  VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),

  NEXT_PUBLIC_APP_URL: z.url(),
  DATABASE_URL: z.url(),
  DATABASE_URL_UNPOOLED: z.url(),
  DATABASE_URL_TEST: z.url().optional(),
  NEON_AUTH_BASE_URL: z.url(),
  NEON_AUTH_COOKIE_SECRET: z.string().min(32),

  VERIFY_MN_MODE: z.enum(["live", "mock"]),
  VERIFY_MN_API_KEY: z.string().startsWith("vrf_").optional(),
  VERIFY_MN_CALLBACK_SECRET: text.optional(),
  VERIFY_MN_CALLBACK_SECRET_PREVIOUS: text.optional(),
  CRON_SECRET: z.string().min(16).optional(),
  EBARIMT_ENABLED: flag,
  SHOW_MOCK_AI: flag,
  // live: OpenAI + Fingerprint. mock: түлхүүргүй, бэлэн хариулттай (хөгжүүлэлт, e2e). production-д хориотой.
  STYLIST_MODE: z.enum(["live", "mock"]).default("live"),

  // Интеграцууд: хөгжүүлэлтэд заавал биш, production-д заавал.
  NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT: z.url().optional(),
  NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY: text.optional(),
  IMAGEKIT_PRIVATE_KEY: text.optional(),
  OPENAI_API_KEY: text.optional(),
  NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY: text.optional(),
  FINGERPRINT_SECRET_API_KEY: text.optional(),
  NEXT_PUBLIC_FINGERPRINT_REGION: z.enum(["us", "eu", "ap"]).default("ap"),
  FINGERPRINT_RULESET_ID: text.optional(),
  RESEND_API_KEY: z.string().startsWith("re_").optional(),
  EMAIL_FROM: text.optional(),
  ADMIN_ALERT_EMAIL: z.email().optional(),
});

type Key = keyof z.infer<typeof shape>;

const requiredWhenLive: Key[] = ["VERIFY_MN_API_KEY", "VERIFY_MN_CALLBACK_SECRET"];
const requiredInProduction: Key[] = [
  "CRON_SECRET",
  "NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT",
  "NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY",
  "IMAGEKIT_PRIVATE_KEY",
  "OPENAI_API_KEY",
  "NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY",
  "FINGERPRINT_SECRET_API_KEY",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "ADMIN_ALERT_EMAIL",
];

const schema = shape.superRefine((env, ctx) => {
  const missing = (keys: Key[], why: string) => {
    for (const key of keys) if (env[key] === undefined) ctx.addIssue({ code: "custom", path: [key], message: why });
  };
  if (env.VERIFY_MN_MODE === "live") missing(requiredWhenLive, "VERIFY_MN_MODE=live үед заавал");
  if (env.VERCEL_ENV !== "production") return;
  if (env.VERIFY_MN_MODE !== "live") ctx.addIssue({ code: "custom", path: ["VERIFY_MN_MODE"], message: "mock горим production-д хориотой" });
  if (env.STYLIST_MODE !== "live") ctx.addIssue({ code: "custom", path: ["STYLIST_MODE"], message: "mock горим production-д хориотой" });
  missing(requiredInProduction, "production-д заавал");
});

export type Env = z.infer<typeof schema>;

/** Алдааны мессежид зөвхөн хувьсагчийн нэр орно, утга хэзээ ч орохгүй. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // .env дахь хоосон мөр (KEY=) нь "байхгүй"-тэй адил.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  const result = schema.safeParse(cleaned);
  if (result.success) return result.data;
  const lines = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
  throw new Error(`Env тохиргоо буруу байна:\n${lines.join("\n")}`);
}
