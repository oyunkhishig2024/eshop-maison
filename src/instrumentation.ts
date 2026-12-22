import { deployEnv } from "@/lib/deploy-env";
import { parseEnv } from "@/lib/env-schema";

/** Сервер эхлэхэд env шалгана. Production-д унана, хөгжүүлэлтэд анхааруулна. */
export function register() {
  try {
    parseEnv({ ...process.env, NETLIFY_CONTEXT: process.env.NETLIFY_CONTEXT, NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL, DEMO_MODE: process.env.DEMO_MODE });
  } catch (err) {
    if (deployEnv(process.env.VERCEL_ENV, process.env.NETLIFY_CONTEXT) === "production") throw err;
    console.warn((err as Error).message);
  }
}
