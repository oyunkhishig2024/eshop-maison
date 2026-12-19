import "server-only";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireUser } from "@/lib/auth/session";

/** Профайлын самбар: сүүлийн хаяг, сүүлийн 2 захиалга. Захиалгын хаяг нь захиалга бүрд хадгалагдсан хуулбар. */
export async function getAccountSummary() {
  const user = await requireUser("/account");
  const paidAnyway = db.select({ id: s.payments.orderId }).from(s.payments).where(inArray(s.payments.status, ["paid", "paid_needs_refund"]));
  const orders = await db
    .select({ id: s.orders.id, createdAt: s.orders.createdAt, status: s.orders.status, totalMnt: s.orders.totalMnt, shippingAddress: s.orders.shippingAddress })
    .from(s.orders)
    .where(and(eq(s.orders.userId, user.id), or(ne(s.orders.status, "cancelled"), inArray(s.orders.id, paidAnyway))))
    .orderBy(desc(s.orders.createdAt))
    .limit(10);
  return { recent: orders.slice(0, 2), address: orders.find((o) => o.shippingAddress.detail)?.shippingAddress ?? null };
}
