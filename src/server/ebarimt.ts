import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { EbarimtRecipient } from "@/db/schema";
import { STORE_NAME } from "@/lib/constants";
import { env } from "@/lib/env";
import { orderNumber } from "@/lib/orders";
import { isOperatorError, VerifyError, type VerifyClient } from "@/lib/verifymn/client";
import { isUniqueViolation } from "./pg-errors";

// eBarimt баримт. Захиалгын одоогийн дүн (нийт - буцаасан) бүрд яг нэг идэвхтэй баримт байх ёстой.
// Дүн өөрчлөгдвөл (буцаалт) баримтыг бүтнээр нь цуцалж, үлдсэн дүнгээр дахин гаргана.
//
// Verify.MN-ийн журам: сугалааны дугаар, QR-ийн агуулга зөвхөн эхний хариунд ирнэ, өөрсдөө ХАДГАЛЖ БОЛОХГҮЙ,
// хэрэглэгчид шууд харуулна. Тиймээс эдгээрийг DB-д бичихгүй, зөвхөн буцаан дамжуулна (хэрэглэгчийн хүсэлтэд).

export type ReceiptMode = "customer" | "background" | "admin";
export type ReceiptOutcome = {
  state: "disabled" | "not_needed" | "waiting" | "issued" | "pending" | "unknown" | "failed" | "stale";
  /** Зөвхөн энэ дуудлага баримтыг гаргасан үед. Хадгалагдахгүй. */
  lottery?: string | null;
  qrData?: string | null;
  code?: string;
};
type Deps = { verify: VerifyClient; enabled?: boolean };
type Receipt = typeof s.ebarimtReceipts.$inferSelect;

/** Хэрэглэгч төлсний дараа сугалааг өөрөө авах цонх: cron энэ хугацаанд баримт гаргахгүй. */
const CUSTOMER_WINDOW_MS = 60 * 60_000;
/** RESULT_UNKNOWN-ийг "хэдэн минутын дараа, 24 цагийн дотор" ижил key-гээр давтана. */
const RETRY_AFTER_MS = 2 * 60_000;
const STALE_MS = 24 * 3_600_000;
/** Бүтэлгүй оролдлогыг автоматаар дахин эхлүүлэхийн өмнөх хүлээлт. */
const FAILED_BACKOFF_MS = 6 * 3_600_000;
const BILLABLE: readonly s.OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded"];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const recipientFields = (recipient: EbarimtRecipient | null) =>
  recipient?.type === "organization" ? { customerRegNo: recipient.customerRegNo } : recipient?.consumerNo ? { consumerNo: recipient.consumerNo } : {};

/** Анхны баримт мөрөөр, буцаалтын дараах баримт нэг мөрөөр (үлдсэн дүн, нэр). */
function buildBody(order: typeof s.orders.$inferSelect, items: (typeof s.orderItems.$inferSelect)[], amount: number) {
  const lines = [
    ...items.map((i) => ({ name: [i.name, i.options].filter(Boolean).join(" · ").slice(0, 200), qty: i.qty, unitPrice: i.unitPriceMnt })),
    ...(order.shippingMnt ? [{ name: "Хүргэлт", qty: 1, unitPrice: order.shippingMnt }] : []),
  ];
  const sum = lines.reduce((total, l) => total + l.qty * l.unitPrice, 0);
  const itemised = order.refundedMnt === 0 && sum === amount && lines.length <= 100;
  return JSON.stringify({
    amount,
    paymentCode: "BANK_TRANSFER_QPAY",
    ...recipientFields(order.ebarimtRecipient),
    ...(itemised ? { items: lines } : { name: `${STORE_NAME} ${orderNumber(order.id)}` }),
  });
}

const stateOf = (receipt: Receipt): ReceiptOutcome["state"] => (receipt.status === "issued" ? "issued" : receipt.status === "pending" ? "pending" : "unknown");

/** Нэг баримтыг (шинэ эсвэл ижил key-тэй давтан) Verify.MN руу илгээнэ. */
async function issue(receipt: Receipt, verify: VerifyClient): Promise<ReceiptOutcome> {
  const delays = [500, 1500];
  for (let attempt = 0; ; attempt++) {
    try {
      const issued = await verify.issueReceipt(receipt.requestBody, receipt.idempotencyKey);
      await db
        .update(s.ebarimtReceipts)
        .set({ status: "issued", ddtd: issued.ddtd, vatMnt: String(issued.vat), issuedAt: new Date(), error: null })
        .where(and(eq(s.ebarimtReceipts.id, receipt.id), inArray(s.ebarimtReceipts.status, ["pending", "result_unknown"])));
      return { state: "issued", lottery: issued.lottery ?? null, qrData: issued.qrData ?? null };
    } catch (e) {
      if (!(e instanceof VerifyError)) throw e;
      // Хүсэлт хүрээгүй нь тодорхой, эсвэл ижил хүсэлт явж байна: ижил key-гээр шууд дахин.
      const transient = e.code === "THIRD_PARTY" || e.code === "IDEMPOTENCY_IN_PROGRESS" || e.status === 429 || e.status >= 500;
      if (transient && attempt < delays.length) {
        await sleep(delays[attempt]);
        continue;
      }
      return settleFailure(receipt, e);
    }
  }
}

async function settleFailure(receipt: Receipt, e: VerifyError): Promise<ReceiptOutcome> {
  const mark = (status: s.EbarimtStatus) => db.update(s.ebarimtReceipts).set({ status, error: e.code }).where(and(eq(s.ebarimtReceipts.id, receipt.id), inArray(s.ebarimtReceipts.status, ["pending", "result_unknown"])));
  // Сүлжээ тасарсан эсвэл RESULT_UNKNOWN: баримт гарсан эсэх тодорхойгүй. Шинэ key ашиглахгүй, ижил key-гээр дараа давтана.
  if (e.status === 0 || e.code === "RESULT_UNKNOWN") {
    await mark("result_unknown");
    return { state: "unknown", code: e.code };
  }
  // Баримт гараагүй, хураамж буцсан: ижил key-гээр дараа дахин.
  if (e.code === "THIRD_PARTY" || e.code === "IDEMPOTENCY_IN_PROGRESS" || e.status === 429 || e.status >= 500) {
    await db.update(s.ebarimtReceipts).set({ error: e.code }).where(eq(s.ebarimtReceipts.id, receipt.id));
    return { state: "pending", code: e.code };
  }
  await mark("failed");
  console.error(`${isOperatorError(e.code) ? "[urgent] " : ""}[ebarimt] receipt for order ${receipt.orderId} failed: ${e.message}`);
  return { state: "failed", code: e.code };
}

/** Гарсан баримтыг цуцална. Аль хэдийн цуцлагдсан эсвэл олдохгүй бол цуцлагдсанд тооцно. */
async function cancel(receipt: Receipt, verify: VerifyClient): Promise<{ ok: true } | { ok: false; code: string }> {
  try {
    await verify.cancelReceipt(receipt.ddtd!);
  } catch (e) {
    if (!(e instanceof VerifyError)) throw e;
    if (e.code !== "ALREADY_RETURNED" && e.code !== "NOT_FOUND") {
      console.error(`${isOperatorError(e.code) ? "[urgent] " : ""}[ebarimt] cancel for order ${receipt.orderId} failed: ${e.message}`);
      return { ok: false, code: e.code };
    }
  }
  await db.update(s.ebarimtReceipts).set({ status: "returned", error: null }).where(eq(s.ebarimtReceipts.id, receipt.id));
  return { ok: true };
}

/**
 * Захиалгын баримтыг одоогийн дүнтэй тааруулна (идемпотент): байхгүй бол гаргана, дүн нь зөрвөл цуцлаад дахин гаргана,
 * тодорхойгүй хариутай бол ижил key-гээр давтана.
 * - customer: төлсөн хэрэглэгчийн хүсэлт. Шинэ баримтыг л гаргана; сугалаа, QR-г буцаана.
 * - background: cron. Хэрэглэгчийн цонх өнгөрсний дараа л шинээр гаргана.
 * - admin: хугацаа хүлээхгүй, бүтэлгүй оролдлогыг шууд дахин эхлүүлнэ.
 */
export async function syncReceipt(orderId: number, deps: Deps, mode: ReceiptMode): Promise<ReceiptOutcome> {
  if (!(deps.enabled ?? env.EBARIMT_ENABLED)) return { state: "disabled" };
  const [order] = await db.select().from(s.orders).where(eq(s.orders.id, orderId));
  if (!order || order.isTest) return { state: "not_needed" };
  // Бодит Verify төлбөртэй захиалгад л: seed болон гараар үүсгэсэн захиалгад баримт гаргахгүй.
  const [payment] = await db.select({ paidAt: s.payments.paidAt }).from(s.payments).where(and(eq(s.payments.orderId, orderId), eq(s.payments.status, "paid")));
  if (!payment) return { state: "not_needed" };

  const wanted = BILLABLE.includes(order.status) ? order.totalMnt - order.refundedMnt : 0;
  let fresh: ReceiptOutcome | undefined;

  for (let round = 0; round < 4; round++) {
    const [active] = await db.select().from(s.ebarimtReceipts).where(and(eq(s.ebarimtReceipts.orderId, orderId), inArray(s.ebarimtReceipts.status, ["pending", "issued", "result_unknown"])));
    if (active) {
      if (mode === "customer") return fresh ?? { state: stateOf(active) };
      if (active.status === "issued") {
        if (active.amountMnt === wanted) return { state: "issued", lottery: fresh?.lottery, qrData: fresh?.qrData };
        const cancelled = await cancel(active, deps.verify);
        if (!cancelled.ok) return { state: "failed", code: cancelled.code };
        continue;
      }
      const age = Date.now() - active.createdAt.getTime();
      if (age > STALE_MS) return { state: "stale" };
      // Админ хүлээхгүй: ижил key-гээр давтах нь аюулгүй (идемпотент). Автомат давталт л богино хүлээлттэй.
      if (mode !== "admin" && age < RETRY_AFTER_MS) return { state: "pending" };
      const retried = await issue(active, deps.verify);
      if (retried.state !== "issued") return retried;
      continue;
    }

    if (wanted <= 0) return { state: "not_needed" };
    if (mode === "background" && payment.paidAt && Date.now() - payment.paidAt.getTime() < CUSTOMER_WINDOW_MS) return { state: "waiting" };
    if (mode !== "admin") {
      const [failed] = await db.select().from(s.ebarimtReceipts).where(and(eq(s.ebarimtReceipts.orderId, orderId), eq(s.ebarimtReceipts.status, "failed"))).orderBy(desc(s.ebarimtReceipts.id)).limit(1);
      if (failed && Date.now() - failed.createdAt.getTime() < FAILED_BACKOFF_MS) return { state: "failed", code: failed.error ?? undefined };
    }

    const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, orderId)).orderBy(asc(s.orderItems.id));
    let receipt: Receipt;
    try {
      [receipt] = await db
        .insert(s.ebarimtReceipts)
        .values({ orderId, idempotencyKey: `ebarimt-${orderId}-${randomUUID().slice(0, 8)}`, requestBody: buildBody(order, items, wanted), amountMnt: wanted })
        .returning();
    } catch (e) {
      if (isUniqueViolation(e)) return { state: "pending" }; // зэрэгцээ хүсэлт түрүүлсэн
      throw e;
    }
    const issued = await issue(receipt, deps.verify);
    if (issued.state !== "issued") return issued;
    fresh = issued;
  }
  return { state: "pending" };
}

/** Cron: гүйцээгүй, тодорхойгүй, дүн нь зөрсөн баримтуудыг засна. */
export async function reconcileReceipts(deps: Deps, limit = 50) {
  if (!(deps.enabled ?? env.EBARIMT_ENABLED)) return { checked: 0 };
  const { rows } = await db.execute<{ id: number }>(sql`
    select o.id from orders o
    where o.is_test = false
      and exists (select 1 from payments p where p.order_id = o.id and p.status = 'paid')
      and (
        (o.status in ('paid', 'processing', 'shipped', 'delivered', 'partially_refunded') and o.total_mnt - o.refunded_mnt > 0
          and not exists (select 1 from ebarimt_receipts r where r.order_id = o.id and r.status in ('pending', 'issued', 'result_unknown')))
        or exists (select 1 from ebarimt_receipts r where r.order_id = o.id and r.status in ('pending', 'result_unknown'))
        or exists (select 1 from ebarimt_receipts r where r.order_id = o.id and r.status = 'issued'
          and r.amount_mnt <> case when o.status in ('paid', 'processing', 'shipped', 'delivered', 'partially_refunded') then o.total_mnt - o.refunded_mnt else 0 end)
      )
    order by o.id
    limit ${limit}`);
  for (const { id } of rows) await syncReceipt(id, deps, "background");
  return { checked: rows.length };
}
