import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { PaymentEventSource, PaymentStatus } from "@/db/schema";
import { isOperatorError, VerifyError, withRetry, type VerifyClient } from "@/lib/verifymn/client";
import { enqueueEmail, kickEmails } from "./email";

// Төлбөр → захиалгын төлөв. Шилжилт бүр мөрийн lock эсвэл нөхцөлт UPDATE-тэй тул callback, polling, cron
// зэрэг, давтан дуудсан ч нэг л удаа биелнэ. Next-ийн API энд хэрэглэхгүй: cache-ийг дуудагч шинэчилнэ.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Settled = { status: PaymentStatus; stockChanged: boolean };

const byVariant = (tx: Tx, orderId: number) =>
  // Мөрүүдийг үргэлж нэг дарааллаар lock хийнэ: deadlock-оос сэргийлнэ.
  tx
    .select({ variantId: s.orderItems.variantId, qty: s.orderItems.qty })
    .from(s.orderItems)
    .where(eq(s.orderItems.orderId, orderId))
    .orderBy(asc(s.orderItems.variantId));

async function releaseIn(tx: Tx, orderId: number, note: string, actor: string) {
  const [order] = await tx
    .update(s.orders)
    .set({ status: "cancelled", holdExpiresAt: null, updatedAt: new Date() })
    .where(and(eq(s.orders.id, orderId), eq(s.orders.status, "pending")))
    .returning({ id: s.orders.id });
  if (!order) return false;
  for (const item of await byVariant(tx, orderId)) {
    if (item.variantId !== null) await tx.update(s.productVariants).set({ stock: sql`${s.productVariants.stock} + ${item.qty}` }).where(eq(s.productVariants.id, item.variantId));
  }
  await tx.insert(s.orderEvents).values({ orderId, status: "cancelled", note, actor });
  return true;
}

/** pending → cancelled, hold-д авсан нөөц буцна. Нэхэмжлэх нь төлөгдөж болох хэвээр тул open үлдэнэ. */
export const releaseOrder = (orderId: number, note: string, actor = "Систем") => db.transaction((tx) => releaseIn(tx, orderId, note, actor));

class OutOfStock extends Error {}

/** Хожуу төлбөр: бүх мөрийн нөөцийг дахин авч чадвал true, эс бөгөөс юу ч өөрчлөхгүй (savepoint). */
async function retake(tx: Tx, orderId: number) {
  const items = await byVariant(tx, orderId);
  try {
    await tx.transaction(async (savepoint) => {
      for (const item of items) {
        if (item.variantId === null) throw new OutOfStock();
        const held = await savepoint
          .update(s.productVariants)
          .set({ stock: sql`${s.productVariants.stock} - ${item.qty}` })
          .where(and(eq(s.productVariants.id, item.variantId), gte(s.productVariants.stock, item.qty)))
          .returning({ id: s.productVariants.id });
        if (!held.length) throw new OutOfStock();
      }
    });
    return true;
  } catch (e) {
    if (e instanceof OutOfStock) return false;
    throw e;
  }
}

/** Verify-ээс PAID, дүн зөв гэж баталгаажсаны дараа л дуудна. */
function markPaid(paymentId: number, paidAt: Date): Promise<Settled> {
  return db.transaction(async (tx) => {
    const [payment] = await tx.select().from(s.payments).where(eq(s.payments.id, paymentId)).for("update");
    if (payment.status === "paid" || payment.status === "paid_needs_refund") return { status: payment.status, stockChanged: false };
    const [order] = await tx.select().from(s.orders).where(eq(s.orders.id, payment.orderId)).for("update");

    const late = order.status === "cancelled";
    const retaken = late && (await retake(tx, order.id));
    const paid = order.status === "pending" || retaken;
    const status: PaymentStatus = paid ? "paid" : "paid_needs_refund";

    if (paid) {
      await tx.update(s.orders).set({ status: "paid", holdExpiresAt: null, paymentMethod: "QPay", updatedAt: new Date() }).where(eq(s.orders.id, order.id));
      await tx.insert(s.orderEvents).values({ orderId: order.id, status: "paid", actor: "Verify.MN", note: late ? "Хожуу төлбөр: нөөцийг дахин авлаа" : null });
      if (order.userId) await removeBought(tx, order.userId, order.id);
      // И-мэйл нь төлбөртэй ИЖИЛ transaction-д дараалалд орно: төлөгдсөн бол заавал илгээгдэнэ, төлөгдөөгүй бол хэзээ ч үгүй.
      await enqueueEmail(tx, { kind: "confirmation", ref: `order:${order.id}`, orderId: order.id });
      // Бага үлдэгдлийн мэдэгдэл зөвхөн төлөгдсөн захиалгаас (орхигдсон checkout-оос биш).
      const low = await tx.execute(sql`select 1 from order_items i join product_variants v on v.id = i.variant_id
        where i.order_id = ${order.id} and v.stock <= v.low_stock_threshold limit 1`);
      if (low.rows.length) await enqueueEmail(tx, { kind: "low_stock", ref: `order:${order.id}`, orderId: order.id });
    } else {
      const note = "Төлбөр орсон ч нөөц хүрэлцэхгүй: буцаалт шаардлагатай";
      await tx.insert(s.orderEvents).values({ orderId: order.id, status: order.status, actor: "Verify.MN", note });
      await enqueueEmail(tx, { kind: "refund_needed", ref: `payment:${payment.id}`, orderId: order.id });
      console.error(`[urgent] payment ${payment.id}: order ${order.id} was paid but needs a refund`);
    }
    await tx.update(s.payments).set({ status, paidAt, error: null, updatedAt: new Date() }).where(eq(s.payments.id, payment.id));
    return { status, stockChanged: retaken };
  });
}

/** Худалдан авсан тоог сагснаас хасна; checkout-оос хойш нэмсэн нь үлдэнэ. */
async function removeBought(tx: Tx, userId: string, orderId: number) {
  await tx.execute(sql`delete from cart_items ci using order_items i, carts c
    where c.user_id = ${userId} and ci.cart_id = c.id and i.order_id = ${orderId} and i.variant_id = ci.variant_id and ci.qty <= i.qty`);
  await tx.execute(sql`update cart_items ci set qty = ci.qty - i.qty from order_items i, carts c
    where c.user_id = ${userId} and ci.cart_id = c.id and i.order_id = ${orderId} and i.variant_id = ci.variant_id`);
}

/**
 * Verify-ээс төлөвийг асуугаад тусгана. Callback, polling, cron, цуцлалт бүгд үүгээр явна.
 * Verify хариулахгүй бол VerifyError шиднэ: дуудагч шийднэ.
 */
export async function checkPayment(paymentId: number, source: PaymentEventSource, verify: VerifyClient): Promise<Settled> {
  const [payment] = await db.select().from(s.payments).where(eq(s.payments.id, paymentId));
  // expired-ийг ч шалгана: дуусахын өмнөхөн төлсөн callback хожуу ирж болно.
  if (!payment.invoiceId || (payment.status !== "open" && payment.status !== "expired")) return { status: payment.status, stockChanged: false };
  const invoice = await verify.getInvoice(payment.invoiceId);
  const log = (type: string, error?: string) => db.insert(s.paymentEvents).values({ invoiceId: payment.invoiceId, source, type, error });

  if (invoice.status === "PAID") {
    const [order] = await db.select({ totalMnt: s.orders.totalMnt }).from(s.orders).where(eq(s.orders.id, payment.orderId));
    if (invoice.amount !== payment.amountMnt || invoice.amount !== order.totalMnt) {
      const error = `Дүн зөрсөн: нэхэмжлэх ${invoice.amount}₮, захиалга ${order.totalMnt}₮`;
      await db.update(s.payments).set({ status: "amount_mismatch", error, updatedAt: new Date() }).where(eq(s.payments.id, payment.id));
      await log("amount_mismatch", error);
      await enqueueEmail(db, { kind: "amount_mismatch", ref: `payment:${payment.id}`, orderId: payment.orderId });
      kickEmails();
      console.error(`[urgent] payment ${payment.id}: amount mismatch`);
      return { status: "amount_mismatch", stockChanged: false };
    }
    const settled = await markPaid(payment.id, invoice.paidAt ? new Date(invoice.paidAt) : new Date());
    await log(settled.status);
    kickEmails();
    return settled;
  }
  if (invoice.status === "EXPIRED" && payment.status === "open") {
    await expire(payment.id);
    await log("expired");
    return { status: "expired", stockChanged: false };
  }
  return { status: payment.status, stockChanged: false };
}

const expire = (paymentId: number) =>
  db.update(s.payments).set({ status: "expired", updatedAt: new Date() }).where(and(eq(s.payments.id, paymentId), eq(s.payments.status, "open")));

/** Шалгалт амжилтгүй бол бүртгээд үргэлжилнэ. */
export async function tryCheckPayment(paymentId: number, source: PaymentEventSource, verify: VerifyClient) {
  try {
    return await checkPayment(paymentId, source, verify);
  } catch (e) {
    if (!(e instanceof VerifyError)) throw e;
    console.warn(`[payments] check ${paymentId} failed: ${e.message}`);
    return undefined;
  }
}

/** creating → open. Бүтэхгүй бол create_failed болгож нөөцийг чөлөөлнө. */
export async function openInvoice(paymentId: number, verify: VerifyClient, delaysMs?: number[]): Promise<{ ok: true } | { ok: false; code: string }> {
  const [payment] = await db.select().from(s.payments).where(eq(s.payments.id, paymentId));
  if (payment.status !== "creating") return payment.status === "create_failed" ? { ok: false, code: payment.error ?? "UNKNOWN" } : { ok: true };
  try {
    const created = await withRetry(() => verify.createInvoice(payment.requestBody, payment.idempotencyKey), delaysMs);
    await db
      .update(s.payments)
      .set({
        status: "open",
        invoiceId: created.invoiceId,
        qrText: created.qrText,
        qrImage: created.qrImage,
        urls: created.urls,
        expiresAt: new Date(created.expiresAt),
        updatedAt: new Date(),
      })
      .where(and(eq(s.payments.id, payment.id), eq(s.payments.status, "creating")));
    return { ok: true };
  } catch (e) {
    if (!(e instanceof VerifyError)) throw e;
    // Ижил key-тэй өөр хүсэлт яг одоо үүсгэж байна: захиалгыг бүү цуцал, тэр (эсвэл cron) гүйцээнэ.
    if (e.code === "IDEMPOTENCY_IN_PROGRESS") return { ok: true };
    console.error(`${isOperatorError(e.code) ? "[urgent] " : ""}[payments] invoice for order ${payment.orderId} failed: ${e.message}`);
    const failed = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(s.payments)
        .set({ status: "create_failed", error: e.code, updatedAt: new Date() })
        .where(and(eq(s.payments.id, payment.id), eq(s.payments.status, "creating")))
        .returning({ id: s.payments.id });
      // Өөр хүсэлт нэхэмжлэхийг аль хэдийн нээсэн бол нөөцийг суллахгүй.
      if (row) await releaseIn(tx, payment.orderId, "Нэхэмжлэх үүсгэж чадсангүй", "Систем");
      return !!row;
    });
    if (failed && isOperatorError(e.code)) {
      // Тохиргоо, үлдэгдлийн алдаа: админд өдөрт нэг удаа (код бүрээр) мэдэгдэнэ.
      await enqueueEmail(db, { kind: "invoice_failed", ref: `${e.code}:${new Date().toISOString().slice(0, 10)}` });
      kickEmails();
    }
    return failed ? { ok: false, code: e.code } : { ok: true };
  }
}

export async function latestPayment(orderId: number) {
  const [payment] = await db.select().from(s.payments).where(eq(s.payments.orderId, orderId)).orderBy(desc(s.payments.id)).limit(1);
  return payment;
}

/**
 * Хугацаа дууссан hold-уудыг суллана. Эхлээд төлөгдсөн эсэхийг асууна; Verify унтарсан ч суллана
 * (хожуу төлбөрийг retake зохицуулна). Нөөц өөрчлөгдсөн бол true.
 */
export async function releaseExpiredHolds(verify: VerifyClient, { orderId, limit = 10 }: { orderId?: number; limit?: number } = {}) {
  const due = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.status, "pending"), lt(s.orders.holdExpiresAt, sql`now()`), orderId ? eq(s.orders.id, orderId) : undefined))
    .orderBy(asc(s.orders.holdExpiresAt))
    .limit(limit);
  let changed = false;
  for (const { id } of due) {
    const payment = await latestPayment(id);
    if (payment?.status === "open") await tryCheckPayment(payment.id, "cron", verify);
    if (await releaseOrder(id, `Төлбөрийн хугацаа дууслаа`)) changed = true;
    await db.update(s.payments).set({ status: "create_failed", error: "HOLD_EXPIRED" }).where(and(eq(s.payments.orderId, id), eq(s.payments.status, "creating")));
  }
  return changed;
}

/** Cron: callback, polling алдсан бүхнийг гүйцээнэ. */
export async function reconcile(verify: VerifyClient) {
  // Нэхэмжлэх үүсгэх явцад тасарсан (process унасан): ижил key-гээр давтана.
  const stuck = await db
    .select({ id: s.payments.id })
    .from(s.payments)
    .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
    .where(and(eq(s.payments.status, "creating"), eq(s.orders.status, "pending"), lt(s.payments.createdAt, sql`now() - interval '2 minutes'`)))
    .limit(20);
  for (const { id } of stuck) await openInvoice(id, verify);

  const released = await releaseExpiredHolds(verify, { limit: 100 });

  const open = await db
    .select({ id: s.payments.id, expired: sql<boolean>`coalesce(${s.payments.expiresAt} < now(), false)` })
    .from(s.payments)
    .where(inArray(s.payments.status, ["open"]))
    .orderBy(asc(s.payments.lastCheckedAt))
    .limit(200);
  let stockChanged = released;
  let failed = 0;
  for (const p of open) {
    await db.update(s.payments).set({ lastCheckedAt: sql`now()` }).where(eq(s.payments.id, p.id));
    try {
      const result = await checkPayment(p.id, "cron", verify);
      stockChanged ||= result.stockChanged;
      // Эцсийн шалгалтаар төлөгдөөгүй нь баталгаажсан.
      if (p.expired && result.status === "open") await expire(p.id);
    } catch (e) {
      if (!(e instanceof VerifyError)) throw e;
      if (p.expired && e.code === "NOT_FOUND") await expire(p.id);
      else failed++;
    }
  }
  return { retried: stuck.length, checked: open.length, failed, stockChanged };
}
