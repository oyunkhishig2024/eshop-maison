import { and, eq, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/session";
import { verifyClient } from "@/lib/verifymn";
import { latestPayment, releaseExpiredHolds, tryCheckPayment } from "@/server/payments";
import { allow } from "@/server/rate-limit";

const error = (status: number) => Response.json({ error: status }, { status });

// Pay хуудас 3 секунд тутам асууна.
export async function GET(_request: NextRequest, { params }: RouteContext<"/api/payments/[orderId]/status">) {
  const user = await getUser();
  if (!user) return error(401);
  const { orderId: raw } = await params;
  if (!/^\d{1,9}$/.test(raw)) return error(404);
  const orderId = Number(raw);
  const mine = and(eq(s.orders.id, orderId), eq(s.orders.userId, user.id));
  const read = async () => (await db.select({ status: s.orders.status }).from(s.orders).where(mine))[0];
  if (!(await read())) return error(404);
  if (!(await allow(`status:${user.id}`, 90, 60))) return error(429);

  const verify = verifyClient();
  let stockChanged = await releaseExpiredHolds(verify, { orderId });
  const payment = await latestPayment(orderId);
  if (payment?.status === "open") {
    // Нэхэмжлэх бүрд Verify-г 3 секундэд нэгээс олонгүй дуудна (хэдэн tab нээсэн ч).
    const [claimed] = await db
      .update(s.payments)
      .set({ lastCheckedAt: sql`now()` })
      .where(and(eq(s.payments.id, payment.id), sql`coalesce(${s.payments.lastCheckedAt} <= now() - interval '2900 milliseconds', true)`))
      .returning({ id: s.payments.id });
    if (claimed) stockChanged ||= (await tryCheckPayment(payment.id, "poll", verify))?.stockChanged ?? false;
  }
  if (stockChanged) revalidateTag("products", "max");
  const order = await read();
  return Response.json({ order: order.status, payment: (await latestPayment(orderId))?.status ?? null }, { headers: { "Cache-Control": "no-store" } });
}
