import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { canRefund, checkRefundAmount, refundStatus } from "@/lib/order-state";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import { formatMnt } from "@/lib/utils";
import { enqueueEmail, kickEmails } from "./email";
import { isUniqueViolation } from "./pg-errors";

// Буцаалтын БҮРТГЭЛ. Мөнгийг админ банкаар өөрөө шилжүүлнэ; Verify.MN, QPay буцаалт хийдэггүй.
// Захиалгын мөрийг lock хийдэг тул зэрэгцээ буцаалт үлдэгдлээс хэтэрч чадахгүй.

export type RefundInput = {
  orderId: number;
  amountMnt: number;
  reason: string;
  method: string;
  bankReference: string;
  /** Нөөцөд буцаах мөр, тоо. Буцаасан бараа нөөцөд эргэж орох эсэхийг админ шийднэ. */
  restock: { itemId: number; qty: number }[];
};
export type RefundResult = { ok: true; status: "refunded" | "partially_refunded"; stockChanged: boolean } | { ok: false; error: string };

class Refusal extends Error {}

export async function refundOrder(admin: { name: string }, input: RefundInput): Promise<RefundResult> {
  try {
    const result = await db.transaction(async (tx) => {
      const [order] = await tx.select().from(s.orders).where(eq(s.orders.id, input.orderId)).for("update");
      if (!order) throw new Refusal("Захиалга олдсонгүй.");

      const payments = await tx.select({ status: s.payments.status }).from(s.payments).where(eq(s.payments.orderId, order.id));
      const needsRefund = payments.some((p) => p.status === "paid_needs_refund");
      if (!canRefund(order.status, needsRefund ? "paid_needs_refund" : null)) {
        throw new Refusal(`«${ORDER_STATUS_LABEL[order.status]}» төлөвтэй захиалгад буцаалт бүртгэх боломжгүй.`);
      }
      const problem = checkRefundAmount(order, input.amountMnt);
      if (problem) throw new Refusal(problem);

      // Нэг мөрийг хоёр удаа жагсаасан бол нэгтгэнэ.
      const picks = [...input.restock.reduce((map, r) => map.set(r.itemId, (map.get(r.itemId) ?? 0) + r.qty), new Map<number, number>())].filter(([, qty]) => qty > 0);
      if (picks.length && order.status === "cancelled") throw new Refusal("Цуцлагдсан захиалгын бараа нөөцөд аль хэдийн буцсан байна.");
      const items = await tx.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id)).orderBy(asc(s.orderItems.variantId));
      const restock = picks.map(([itemId, qty]) => {
        const item = items.find((i) => i.id === itemId);
        if (!item) throw new Refusal("Сонгосон бараа энэ захиалгад алга.");
        const room = item.qty - item.restockedQty;
        if (qty > room) throw new Refusal(room > 0 ? `«${item.name}»: нөөцөд буцаах боломжтой ${room} ширхэг.` : `«${item.name}» нөөцөд аль хэдийн буцсан.`);
        return { item, qty };
      }).sort((a, b) => (a.item.variantId ?? 0) - (b.item.variantId ?? 0));

      const [refund] = await tx.insert(s.refunds).values({ orderId: order.id, amountMnt: input.amountMnt, reason: input.reason, method: input.method, bankReference: input.bankReference, createdBy: admin.name }).returning({ id: s.refunds.id });
      const refundedMnt = order.refundedMnt + input.amountMnt;
      const status = refundStatus(order.totalMnt, refundedMnt);
      await tx.update(s.orders).set({ status, refundedMnt, updatedAt: new Date() }).where(eq(s.orders.id, order.id));

      // Мөр бүр нэг л удаа сэргэнэ (restocked_qty). variant-ын дарааллаар: deadlock-оос сэргийлнэ.
      for (const { item, qty } of restock) {
        await tx.update(s.orderItems).set({ restockedQty: sql`${s.orderItems.restockedQty} + ${qty}` }).where(eq(s.orderItems.id, item.id));
        if (item.variantId !== null) await tx.update(s.productVariants).set({ stock: sql`${s.productVariants.stock} + ${qty}` }).where(eq(s.productVariants.id, item.variantId));
      }
      const restocked = restock.reduce((n, r) => n + r.qty, 0);
      const note = [`Буцаалт ${formatMnt(input.amountMnt)}`, input.bankReference, restocked ? `${restocked} ширхэг нөөцөд буцав` : null].filter(Boolean).join(" · ");
      await tx.insert(s.orderEvents).values({ orderId: order.id, status, note, actor: admin.name });
      await enqueueEmail(tx, { kind: "refunded", ref: `refund:${refund.id}`, orderId: order.id });
      return { ok: true as const, status, stockChanged: restocked > 0 };
    });
    kickEmails();
    return result;
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, error: e.message };
    if (isUniqueViolation(e)) return { ok: false, error: "Энэ гүйлгээний дугаар өөр буцаалтад бүртгэгдсэн байна." };
    throw e;
  }
}

export const refundsOf = (orderId: number) => db.select().from(s.refunds).where(eq(s.refunds.orderId, orderId)).orderBy(desc(s.refunds.id));
