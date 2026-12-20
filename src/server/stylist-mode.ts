import "server-only";
import { env } from "@/lib/env";

/**
 * Чат ажиллах горим. Түлхүүр дутуу live орчинд (хөгжүүлэлт, CI) null: товч харагдахгүй, апп хэвийн ажиллана.
 * Production-д түлхүүрүүд env шалгалтаар заавал байна, mock хориотой.
 */
export function stylistMode(): "live" | "mock" | null {
  if (env.STYLIST_MODE === "mock") return "mock";
  const ready = env.OPENAI_API_KEY && env.FINGERPRINT_SECRET_API_KEY && env.NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY;
  return ready ? "live" : null;
}
