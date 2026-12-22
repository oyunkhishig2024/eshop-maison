import { vatIncluded } from "@/lib/vat";
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { Address, EbarimtRecipient } from "@/db/schema";
import { CITY, HOLD_MINUTES, MAX_INVOICE_MNT, MIN_INVOICE_MNT, orderTotals, type CheckoutInput } from "@/lib/checkout";
import { STORE_NAME } from "@/lib/constants";
import { orderNumber } from "@/lib/orders";
import type { VerifyClient } from "@/lib/verifymn/client";
import { latestPayment, openInvoice, releaseExpiredHolds, releaseOrder, tryCheckPayment } from "./payments";

// Сагс → захиалга + нөөцийн hold + Verify нэхэмжлэх. Үнэ, дүнг зөвхөн DB-ээс авна.

type Deps = { verify: VerifyClient; appUrl: string; retryDelaysMs?: number[] };
export type Placed = { ok: true; orderId: number } | { ok: false; error: string };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

class UserError extends Error {}

const INVOICE_FAILED = "Төлбөрийн нэхэмжлэх үүсгэж чадсангүй. Мөнгө хасагдаагүй, дахин оролдоно уу.";
const TEST_ORDER_MNT = 100;

const holdUntil = () => sql`now() + make_interval(mins => ${HOLD_MINUTES})`;

const pendingOrder = async (userId: string) =>
  (await db.select().from(s.orders).where(and(eq(s.orders.userId, userId), eq(s.orders.status, "pending"))))[0];

const isUniqueViolation = (e: unknown): boolean => {
  const error = e as { code?: string; cause?: unknown } | undefined;
  return error?.code === "23505" || (!!error?.cause && isUniqueViolation(error.cause));
};

async function cartRows(userId: string) {
  return db
    .select({
      variantId: s.productVariants.id,
      productId: s.products.id,
      name: s.products.name,
      sku: s.productVariants.sku,
      color: s.productVariants.color,
      size: s.productVariants.size,
      priceMnt: s.productVariants.priceMnt,
      qty: s.cartItems.qty,
      colors: s.products.colors,
      image: sql<string | null>`(select url from product_media m where m.product_id = ${s.products.id} and m.type = 'image' order by m.position limit 1)`,
    })
    .from(s.carts)
    .innerJoin(s.cartItems, eq(s.cartItems.cartId, s.carts.id))
    .innerJoin(s.productVariants, eq(s.productVariants.id, s.cartItems.variantId))
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(and(eq(s.carts.userId, userId), eq(s.products.status, "active")))
    .orderBy(asc(s.productVariants.id)); // hold-ийг нэг дарааллаар: deadlock-оос сэргийлнэ
}

/** `order-<id>-…`: тестийн болон бодит орчны захиалгын дугаар давхцдаг тул санамсаргүй төгсгөлтэй. Нэг удаа үүсгээд DB-д хадгална. */
async function insertPayment(tx: Tx, orderId: number, amountMnt: number, appUrl: string) {
  const base = appUrl.replace(/\/+$/, "");
  const requestBody = JSON.stringify({
    amount: amountMnt,
    description: `${STORE_NAME} ${orderNumber(orderId)}`,
    // Verify зөвхөн https callback авна; локалд polling, cron баталгаажуулна.
    ...(base.startsWith("https://") && { callbackUrl: `${base}/api/verify/qpay/callback?order=${orderId}` }),
  });
  const [payment] = await tx
    .insert(s.payments)
    .values({ orderId, idempotencyKey: `order-${orderId}-${randomUUID().slice(0, 8)}`, requestBody, amountMnt })
    .returning({ id: s.payments.id });
  return payment.id;
}

/** Байгаа pending захиалгын нэхэмжлэх рүү буцаана. Нэхэмжлэх нь үүсч дуусаагүй бол үүсгэнэ. */
async function resume(orderId: number, deps: Deps): Promise<Placed> {
  const payment = await latestPayment(orderId);
  if (payment?.status === "creating") {
    const opened = await openInvoice(payment.id, deps.verify, deps.retryDelaysMs);
    if (!opened.ok) return { ok: false, error: INVOICE_FAILED };
  }
  return { ok: true, orderId };
}

export async function placeOrder(user: { id: string; email: string }, input: CheckoutInput, deps: Deps): Promise<Placed> {
  await releaseExpiredHolds(deps.verify);

  const lines = await cartRows(user.id);
  if (!lines.length) return { ok: false, error: "Таны сагс хоосон байна." };
  const totals = orderTotals(lines.reduce((sum, l) => sum + l.priceMnt * l.qty, 0), input.shippingMethod);
  if (totals.totalMnt < MIN_INVOICE_MNT || totals.totalMnt > MAX_INVOICE_MNT) return { ok: false, error: "Захиалгын дүн QPay-ийн хязгаараас гарсан байна." };

  const cartHash = createHash("sha256")
    .update(JSON.stringify([lines.map((l) => [l.variantId, l.qty, l.priceMnt]), input.shippingMethod]))
    .digest("hex");
  const shippingAddress: Address = { name: input.name, phone: input.phone, city: CITY, district: input.district, khoroo: input.khoroo, detail: input.detail };
  const ebarimtRecipient: EbarimtRecipient =
    input.receipt === "organization" ? { type: "organization", customerRegNo: input.customerRegNo } : { type: "citizen", ...(input.consumerNo && { consumerNo: input.consumerNo }) };
  const details = { phone: input.phone, shippingAddress, ebarimtRecipient };

  const existing = await pendingOrder(user.id);
  if (existing) {
    const payment = await latestPayment(existing.id);
    if (existing.cartHash === cartHash && (payment?.status === "open" || payment?.status === "creating")) {
      // Ижил сагс: шинэ нэхэмжлэх үүсгэхгүй, хаягийн өөрчлөлтийг л хадгална.
      await db.update(s.orders).set({ ...details, updatedAt: new Date() }).where(and(eq(s.orders.id, existing.id), eq(s.orders.status, "pending")));
      return resume(existing.id, deps);
    }
    if (payment?.status === "open" && (await tryCheckPayment(payment.id, "poll", deps.verify))?.status === "paid") return { ok: true, orderId: existing.id };
    await releaseOrder(existing.id, "Сагс өөрчлөгдсөн тул шинэ захиалгаар солив");
  }

  let created: { orderId: number; paymentId: number };
  try {
    created = await db.transaction(async (tx) => {
      const [order] = await tx
        .insert(s.orders)
        .values({ ...details, userId: user.id, email: user.email, shippingMethod: input.shippingMethod, ...totals, cartHash, holdExpiresAt: holdUntil() })
        .returning({ id: s.orders.id });
      for (const l of lines) {
        const [held] = await tx
          .update(s.productVariants)
          .set({ stock: sql`${s.productVariants.stock} - ${l.qty}` })
          .where(and(eq(s.productVariants.id, l.variantId), gte(s.productVariants.stock, l.qty)))
          .returning({ id: s.productVariants.id });
        if (!held) {
          const [{ stock }] = await tx.select({ stock: s.productVariants.stock }).from(s.productVariants).where(eq(s.productVariants.id, l.variantId));
          throw new UserError(stock > 0 ? `«${l.name}» нөөцөд ${stock} ширхэг л байна. Тоог бууруулна уу.` : `«${l.name}» дууссан байна. Сагснаас хасна уу.`);
        }
      }
      await tx.insert(s.orderItems).values(
        lines.map((l) => ({
          orderId: order.id,
          productId: l.productId,
          variantId: l.variantId,
          name: l.name,
          sku: l.sku,
          options: [l.color, l.size].filter(Boolean).join(" · ") || null,
          imageUrl: l.colors.find((c) => c.name === l.color)?.image ?? l.image ?? "",
          unitPriceMnt: l.priceMnt,
          qty: l.qty,
        })),
      );
      await tx.insert(s.orderEvents).values({ orderId: order.id, status: "pending", actor: "Хэрэглэгч" });
      return { orderId: order.id, paymentId: await insertPayment(tx, order.id, totals.totalMnt, deps.appUrl) };
    });
  } catch (e) {
    // Зэрэгцээ хүсэлт түрүүлсэн (давхар дарсан): түүний захиалга руу. Нэг хэрэглэгчид нэг л pending байдгийг DB баталгаажуулна.
    const winner = isUniqueViolation(e) || e instanceof UserError ? await pendingOrder(user.id) : undefined;
    if (winner?.cartHash === cartHash) return resume(winner.id, deps);
    if (e instanceof UserError) return { ok: false, error: e.message };
    throw e;
  }

  const opened = await openInvoice(created.paymentId, deps.verify, deps.retryDelaysMs);
  return opened.ok ? { ok: true, orderId: created.orderId } : { ok: false, error: INVOICE_FAILED };
}

/** Админы 100₮-ийн бодит туршилт: бараа, нөөц, хүргэлтгүй. Тайланд орохгүй (is_test). */
export async function placeTestOrder(admin: { id: string; name: string; email: string }, deps: Deps): Promise<Placed> {
  const existing = await pendingOrder(admin.id);
  if (existing && !existing.isTest) return { ok: false, error: `Танд төлөгдөөгүй захиалга (${orderNumber(existing.id)}) байна. Эхлээд төлөх эсвэл цуцална уу.` };
  if (existing) await releaseOrder(existing.id, "Шинэ туршилтын захиалгаар солив", admin.name);

  const created = await db.transaction(async (tx) => {
    const [order] = await tx
      .insert(s.orders)
      .values({
        userId: admin.id,
        email: admin.email,
        phone: "00000000",
        subtotalMnt: TEST_ORDER_MNT,
        totalMnt: TEST_ORDER_MNT,
        taxMnt: vatIncluded(TEST_ORDER_MNT),
        shippingAddress: { name: admin.name, phone: "00000000", city: CITY, district: "-", khoroo: "-", detail: "Төлбөрийн туршилт" },
        holdExpiresAt: holdUntil(),
        isTest: true,
      })
      .returning({ id: s.orders.id });
    await tx.insert(s.orderEvents).values({ orderId: order.id, status: "pending", actor: admin.name, note: "100₮-ийн туршилтын захиалга" });
    return { orderId: order.id, paymentId: await insertPayment(tx, order.id, TEST_ORDER_MNT, deps.appUrl) };
  });
  const opened = await openInvoice(created.paymentId, deps.verify, deps.retryDelaysMs);
  return opened.ok ? { ok: true, orderId: created.orderId } : { ok: false, error: `${INVOICE_FAILED} (${opened.code})` };
}
