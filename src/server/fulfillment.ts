import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { nextFulfillment, stageOf, type Stage } from "@/lib/order-state";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import type { VerifyClient } from "@/lib/verifymn/client";
import { enqueueEmail, kickEmails } from "./email";
import { latestPayment, releaseOrder, tryCheckPayment } from "./payments";

// Админы захиалгын шилжилт. Дурын төлөв рүү биш: зөвхөн нэг алхам урагш (lib/order-state.ts).
// paid-ийг зөвхөн төлбөрийн баталгаажуулалт тавина.

export type Outcome = { ok: true; stockChanged?: boolean } | { ok: false; error: string };

const clean = (value?: string | null) => value?.trim() || null;

export async function advanceOrder(admin: { name: string }, input: { orderId: number; to: Stage; carrier?: string; trackingNumber?: string }): Promise<Outcome> {
  const outcome = await advance(admin, input);
  if (outcome.ok && (input.to === "shipped" || input.to === "delivered")) kickEmails();
  return outcome;
}

async function advance(admin: { name: string }, input: { orderId: number; to: Stage; carrier?: string; trackingNumber?: string }): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(s.orders).where(eq(s.orders.id, input.orderId)).for("update");
    if (!order) return { ok: false, error: "Захиалга олдсонгүй." };
    const history = (await tx.select({ status: s.orderEvents.status }).from(s.orderEvents).where(eq(s.orderEvents.orderId, order.id)).orderBy(asc(s.orderEvents.id))).map((e) => e.status);
    if (nextFulfillment(order.status, history) !== input.to) {
      return { ok: false, error: `«${ORDER_STATUS_LABEL[order.status]}» төлөвөөс «${ORDER_STATUS_LABEL[input.to]}» руу шилжүүлэх боломжгүй.` };
    }
    const shipping = input.to === "shipped" ? { carrier: clean(input.carrier), trackingNumber: clean(input.trackingNumber) } : {};
    await tx.update(s.orders).set({ status: input.to, ...shipping, updatedAt: new Date() }).where(eq(s.orders.id, order.id));
    const note = input.to === "shipped" ? [shipping.carrier, shipping.trackingNumber].filter(Boolean).join(" · ") || null : null;
    await tx.insert(s.orderEvents).values({ orderId: order.id, status: input.to, note, actor: admin.name });
    // Хэрэглэгчид и-мэйл: статустай ИЖИЛ transaction-д дараалалд орно, дараа нь бодитоор илгээгдэнэ.
    if (input.to === "shipped" || input.to === "delivered") await enqueueEmail(tx, { kind: input.to, ref: `order:${order.id}`, orderId: order.id });
    return { ok: true };
  });
}

/** Тээвэрлэгч, tracking-ийг хүргэлтэд гарсны дараа засна. */
export async function setTracking(admin: { name: string }, input: { orderId: number; carrier?: string; trackingNumber?: string }): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(s.orders).where(eq(s.orders.id, input.orderId)).for("update");
    if (!order) return { ok: false, error: "Захиалга олдсонгүй." };
    const history = (await tx.select({ status: s.orderEvents.status }).from(s.orderEvents).where(eq(s.orderEvents.orderId, order.id))).map((e) => e.status);
    const stage = stageOf(order.status, history);
    if (stage !== "shipped" && stage !== "delivered") return { ok: false, error: "Хүргэлтэд гараагүй захиалгад tracking нэмэх боломжгүй." };
    const carrier = clean(input.carrier);
    const trackingNumber = clean(input.trackingNumber);
    await tx.update(s.orders).set({ carrier, trackingNumber, updatedAt: new Date() }).where(eq(s.orders.id, order.id));
    await tx.insert(s.orderEvents).values({ orderId: order.id, status: order.status, note: `Tracking шинэчлэв: ${[carrier, trackingNumber].filter(Boolean).join(" · ") || "хоосон"}`, actor: admin.name });
    return { ok: true };
  });
}

/** Төлөгдөөгүй (pending) захиалгыг цуцалж hold-ийн нөөцийг буцаана. Төлөгдсөн захиалгыг буцаалтаар хаана. */
export async function cancelPendingOrder(admin: { name: string }, orderId: number, verify: VerifyClient): Promise<Outcome> {
  // Цуцлахын өмнө яг одоо төлөгдсөн эсэхийг асууна.
  const payment = await latestPayment(orderId);
  if (payment?.status === "open" && (await tryCheckPayment(payment.id, "poll", verify))?.status === "paid") {
    return { ok: false, error: "Төлбөр дөнгөж орлоо. Захиалга төлөгдсөн тул цуцлах боломжгүй." };
  }
  const released = await releaseOrder(orderId, "Админ цуцалсан", admin.name);
  return released ? { ok: true, stockChanged: true } : { ok: false, error: "Зөвхөн төлбөр хүлээж буй захиалгыг цуцална." };
}
