import "server-only";
import { and, asc, desc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireUser } from "@/lib/auth/session";

// Захиалгыг хэзээ ч кэшлэхгүй: хувийн, төлөв бүр өөрчлөгдөнө.

export async function getMyOrders() {
  const user = await requireUser("/account/orders");
  // Төлөгдөөгүй орхисон, цуцалсан оролдлогыг харуулахгүй; мөнгө нь орсон бол заавал харуулна.
  const paidAnyway = db.select({ id: s.payments.orderId }).from(s.payments).where(inArray(s.payments.status, ["paid", "paid_needs_refund"]));
  return db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.userId, user.id), or(ne(s.orders.status, "cancelled"), inArray(s.orders.id, paidAnyway))))
    .orderBy(desc(s.orders.createdAt));
}

/** Эзэмшлийг query дотор шалгана: бусдын захиалгын дугаар "олдсонгүй" гэж харагдана. */
export async function getMyOrder(rawId: string) {
  const user = await requireUser(`/account/orders/${encodeURIComponent(rawId)}`);
  const id = Number(rawId);
  if (!/^\d{1,9}$/.test(rawId)) return undefined;
  const [order] = await db.select().from(s.orders).where(and(eq(s.orders.id, id), eq(s.orders.userId, user.id)));
  if (!order) return undefined;
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id)).orderBy(asc(s.orderItems.id));
  return { ...order, items };
}
