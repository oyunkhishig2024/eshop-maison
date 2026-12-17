import { parseEnv } from "@/lib/env-schema";

/** Сервер эхлэхэд env шалгана. Production-д унана, хөгжүүлэлтэд анхааруулна. */
export function register() {
  try {
    parseEnv(process.env);
  } catch (err) {
    if (process.env.VERCEL_ENV === "production") throw err;
    console.warn((err as Error).message);
  }
}
