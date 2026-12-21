import { deployEnv } from "@/lib/deploy-env";
import { parseEnv } from "@/lib/env-schema";

/** Сервер эхлэхэд env шалгана. Production-д унана, хөгжүүлэлтэд анхааруулна. */
export function register() {
  try {
    parseEnv({ ...process.env, NETLIFY_CONTEXT: process.env.NETLIFY_CONTEXT });
  } catch (err) {
    if (deployEnv(process.env.VERCEL_ENV, process.env.NETLIFY_CONTEXT) === "production") throw err;
    console.warn((err as Error).message);
  }
}
