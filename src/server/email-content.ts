import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { EmailKind } from "@/db/schema";
import { receiptItems, SAFE_ID, ubDate, type EmailPayload } from "@/lib/email-templates";
import { orderNumber } from "@/lib/orders";

export type EmailContent = { recipient: string; payload: EmailPayload };
type Row = { kind: EmailKind; ref: string; orderId: number | null };

/**
 * email_log мөрийг Verify.MN-ийн бэлэн загвар болгоно. Захиалга устсан, нөхцөл өөрчлөгдсөн бол null.
 *  - confirmation → receipt.payment (бараа, хүргэлт, дүн)
 *  - shipped, delivered → order.shipped, order.delivered
 *  - refunded → payment.refunded (энэ буцаалтын дүн)
 */
export async function buildEmail(row: Row): Promise<EmailContent | null> {
  if (row.orderId === null) return null;
  const [order] = await db.select().from(s.orders).where(eq(s.orders.id, row.orderId));
  if (!order) return null;
  const orderId = orderNumber(order.id);
  if (!SAFE_ID.test(orderId)) throw new Error(`Захиалгын дугаар имэйлийн загварт тохирохгүй: ${orderId}`);
  const recipient = order.email;

  switch (row.kind) {
    case "confirmation": {
      const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id)).orderBy(asc(s.orderItems.id));
      return { recipient, payload: { type: "receipt.payment", data: { ref: orderId, items: receiptItems(items, order.shippingMnt), amount: order.totalMnt, date: ubDate(order.createdAt) } } };
    }
    case "shipped":
      return { recipient, payload: { type: "order.shipped", data: { orderId, amount: order.totalMnt } } };
    case "delivered":
      return { recipient, payload: { type: "order.delivered", data: { orderId, amount: order.totalMnt } } };
    case "refunded": {
      const refundId = Number(/^refund:(\d+)/.exec(row.ref)?.[1]);
      const [refund] = Number.isInteger(refundId) ? await db.select().from(s.refunds).where(eq(s.refunds.id, refundId)) : [];
      if (!refund) return null;
      return { recipient, payload: { type: "payment.refunded", data: { amount: refund.amountMnt, ref: `RF-${refund.id}` } } };
    }
  }
}
