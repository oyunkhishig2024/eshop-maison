import "server-only";
import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";

/** Тогтмол цонхтой тоолуур, нэг атом upsert: serverless instance-үүд хооронд ч ажиллана. */
export async function allow(key: string, limit: number, windowSeconds: number) {
  const size = windowSeconds * 1000;
  const [row] = await db
    .insert(s.rateLimits)
    .values({ key, windowStart: new Date(Math.floor(Date.now() / size) * size), count: 1 })
    .onConflictDoUpdate({ target: [s.rateLimits.key, s.rateLimits.windowStart], set: { count: sql`${s.rateLimits.count} + 1` } })
    .returning({ count: s.rateLimits.count });
  return row.count <= limit;
}

export const clearOldRateLimits = () => db.delete(s.rateLimits).where(lt(s.rateLimits.windowStart, sql`now() - interval '1 day'`));
