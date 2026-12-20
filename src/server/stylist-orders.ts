import "server-only";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { orderNumber, ORDER_STATUS_LABEL } from "@/lib/orders";
import type { OrderCardData } from "@/lib/stylist";
import { formatDate } from "@/lib/utils";

export type StylistOrder = OrderCardData & { shippingMethod: string; carrier: string | null; trackingNumber: string | null };

/**
 * Хэрэглэгчийн сүүлийн 10 захиалга. Зөвхөн энэ хэрэглэгчийнх (userId query дотор), хэзээ ч кэшлэхгүй.
 * Төлөгдөөгүй, цуцлагдсан оролдлогыг "Миний захиалга" хуудастай адил нуух.
 */
export async function recentOrdersFor(userId: string): Promise<StylistOrder[]> {
  const paidAnyway = db.select({ id: s.payments.orderId }).from(s.payments).where(inArray(s.payments.status, ["paid", "paid_needs_refund"]));
  const rows = await db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.userId, userId), or(ne(s.orders.status, "cancelled"), inArray(s.orders.id, paidAnyway))))
    .orderBy(desc(s.orders.createdAt))
    .limit(10);
  if (!rows.length) return [];
  const items = await db
    .select({ orderId: s.orderItems.orderId, name: s.orderItems.name, options: s.orderItems.options, qty: s.orderItems.qty })
    .from(s.orderItems)
    .where(
      inArray(
        s.orderItems.orderId,
        rows.map((o) => o.id),
      ),
    )
    .orderBy(s.orderItems.id);
  return rows.map((o) => ({
    id: o.id,
    number: orderNumber(o.id),
    status: ORDER_STATUS_LABEL[o.status],
    date: formatDate(o.createdAt),
    totalMnt: o.totalMnt,
    items: items.filter((i) => i.orderId === o.id).map((i) => ({ name: i.options ? `${i.name} (${i.options})` : i.name, qty: i.qty })),
    shippingMethod: o.shippingMethod === "express" ? "шуурхай" : "стандарт",
    carrier: o.carrier,
    trackingNumber: o.trackingNumber,
  }));
}

export const toOrderCard = ({ id, number, status, date, totalMnt, items }: StylistOrder): OrderCardData => ({ id, number, status, date, totalMnt, items });
