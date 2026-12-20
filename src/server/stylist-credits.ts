import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { STYLIST_DAILY_CREDITS } from "@/lib/stylist";

const FEATURE = "stylist";
/** Өдрийн хил Улаанбаатарын цагаар (UTC+8): шөнө дундад шинэчлэгдэнэ. */
const today = sql`(now() at time zone 'Asia/Ulaanbaatar')::date`;

export async function creditsLeft(visitorId: string) {
  const [row] = await db
    .select({ count: s.aiUsage.count })
    .from(s.aiUsage)
    .where(and(eq(s.aiUsage.visitorId, visitorId), eq(s.aiUsage.feature, FEATURE), eq(s.aiUsage.day, today)));
  return Math.max(0, STYLIST_DAILY_CREDITS - (row?.count ?? 0));
}

/**
 * Нэг эрхийг нэг атом SQL-ээр авна: зэрэгцээ хүсэлт хэдийг ч илгээсэн хязгаараас хэтрэхгүй.
 * Буцаах `day` нь буцааж өгөхөд хэрэгтэй (шөнө дундыг давсан хүсэлтийн эрх өөр өдөр рүү буцахгүй).
 */
export async function takeCredit(visitorId: string): Promise<{ ok: true; left: number; day: string } | { ok: false }> {
  const [row] = await db
    .insert(s.aiUsage)
    .values({ visitorId, feature: FEATURE, day: today, count: 1 })
    .onConflictDoUpdate({
      target: [s.aiUsage.visitorId, s.aiUsage.feature, s.aiUsage.day],
      set: { count: sql`${s.aiUsage.count} + 1` },
      setWhere: lt(s.aiUsage.count, STYLIST_DAILY_CREDITS),
    })
    .returning({ count: s.aiUsage.count, day: s.aiUsage.day });
  // setWhere биелээгүй бол мөр буцахгүй: эрх дууссан.
  if (!row) return { ok: false };
  return { ok: true, left: Math.max(0, STYLIST_DAILY_CREDITS - row.count), day: row.day };
}

/** OpenAI алдвал хэрэглэгчийн эрхийг буцаана. */
export async function giveBackCredit(visitorId: string, day: string) {
  await db
    .update(s.aiUsage)
    .set({ count: sql`greatest(${s.aiUsage.count} - 1, 0)` })
    .where(and(eq(s.aiUsage.visitorId, visitorId), eq(s.aiUsage.feature, FEATURE), eq(s.aiUsage.day, day)));
}

export const clearOldAiUsage = () => db.delete(s.aiUsage).where(lt(s.aiUsage.day, sql`${today} - 30`));
