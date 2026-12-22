import { z } from "zod";
import { deployEnv } from "./deploy-env.ts";

const flag = z.enum(["true", "false"]).default("false").transform((v) => v === "true");
const text = z.string().min(1);

const shape = z.object({
  VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),
  NETLIFY_CONTEXT: z.string().optional(), // next.config.ts шигтгэнэ (зөвхөн Netlify)

  // true: нийтийн демо. Production deploy-д mock төлбөр, дутуу интеграцийг зөвшөөрнө. Жинхэнэ дэлгүүрт хэзээ ч асаахгүй.
  DEMO_MODE: flag,

  NEXT_PUBLIC_APP_URL: z.url(), // Netlify дээр хоосон бол next.config.ts сайтын хаягаар бөглөнө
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
  // Демо нь бодит төлбөртэй хэзээ ч хамт ажиллахгүй.
  if (env.DEMO_MODE && env.VERIFY_MN_MODE === "live") ctx.addIssue({ code: "custom", path: ["DEMO_MODE"], message: "VERIFY_MN_MODE=live үед хориотой" });
  if (env.DEMO_MODE || deployEnv(env.VERCEL_ENV, env.NETLIFY_CONTEXT) !== "production") return;
  if (env.VERIFY_MN_MODE !== "live") ctx.addIssue({ code: "custom", path: ["VERIFY_MN_MODE"], message: "mock горим production-д хориотой" });
  if (env.STYLIST_MODE !== "live") ctx.addIssue({ code: "custom", path: ["STYLIST_MODE"], message: "mock горим production-д хориотой" });
  missing(requiredInProduction, "production-д заавал");
});

export type Env = z.infer<typeof schema> & { DEPLOY_ENV: ReturnType<typeof deployEnv> };

/** Алдааны мессежид зөвхөн хувьсагчийн нэр орно, утга хэзээ ч орохгүй. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // .env дахь хоосон мөр (KEY=) нь "байхгүй"-тэй адил.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  if (cleaned.DEMO_MODE === "true") cleaned.VERIFY_MN_MODE ??= "mock";
  const result = schema.safeParse(cleaned);
  if (result.success) return { ...result.data, DEPLOY_ENV: deployEnv(result.data.VERCEL_ENV, result.data.NETLIFY_CONTEXT) };
  const lines = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
  throw new Error(`Env тохиргоо буруу байна:\n${lines.join("\n")}`);
}
