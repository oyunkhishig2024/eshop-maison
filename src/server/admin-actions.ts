"use server";

import { refresh, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { REFUND_METHODS } from "@/lib/order-state";
import { verifyClient } from "@/lib/verifymn";
import { syncReceipt, type ReceiptOutcome } from "./ebarimt";
import { emailRow, flushEmails, resendConfirmation, retryEmail } from "./email";
import { advanceOrder, cancelPendingOrder, setTracking, type Outcome } from "./fulfillment";
import { setStock, type StockResult } from "./inventory";
import { refundOrder } from "./refunds";

// "use server": export бүр гаднаас дуудаж болно. Функц бүр requireAdmin() болон zod-оор өөрөө шалгана.

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const orderId = z.int().positive().max(2_147_483_647);
const text = (max: number) => z.string().trim().max(max);
const BAD_INPUT = { ok: false as const, error: "Оруулсан мэдээлэл буруу байна." };

const done = (outcome: Outcome): ActionResult => {
  if (!outcome.ok) return outcome;
  if (outcome.stockChanged) updateTag("products");
  refresh();
  return { ok: true };
};

export async function advanceOrderAction(raw: { orderId: number; to: string; carrier?: string; trackingNumber?: string }): Promise<ActionResult> {
  const admin = await requireAdmin("/admin/orders");
  const input = z.object({ orderId, to: z.enum(["processing", "shipped", "delivered"]), carrier: text(80).optional(), trackingNumber: text(80).optional() }).safeParse(raw);
  if (!input.success) return BAD_INPUT;
  return done(await advanceOrder(admin, input.data));
}

export async function setTrackingAction(raw: { orderId: number; carrier?: string; trackingNumber?: string }): Promise<ActionResult> {
  const admin = await requireAdmin("/admin/orders");
  const input = z.object({ orderId, carrier: text(80).optional(), trackingNumber: text(80).optional() }).safeParse(raw);
  if (!input.success) return BAD_INPUT;
  return done(await setTracking(admin, input.data));
}

export async function cancelPendingOrderAction(raw: { orderId: number }): Promise<ActionResult> {
  const admin = await requireAdmin("/admin/orders");
  const input = z.object({ orderId }).safeParse(raw);
  if (!input.success) return BAD_INPUT;
  return done(await cancelPendingOrder(admin, input.data.orderId, verifyClient()));
}

export async function refundOrderAction(raw: {
  orderId: number;
  amountMnt: number;
  reason: string;
  method: string;
  bankReference: string;
  restock: { itemId: number; qty: number }[];
}): Promise<ActionResult> {
  const admin = await requireAdmin("/admin/orders");
  const input = z
    .object({
      orderId,
      amountMnt: z.int().positive().max(100_000_000),
      reason: text(300).pipe(z.string().min(3, "Шалтгаанаа бичнэ үү.")),
      method: z.enum(REFUND_METHODS),
      bankReference: text(100).pipe(z.string().min(3, "Гүйлгээний дугаараа оруулна уу.")),
      restock: z.array(z.object({ itemId: z.int().positive(), qty: z.int().min(0).max(1000) })).max(100),
    })
    .safeParse(raw);
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? BAD_INPUT.error };

  const result = await refundOrder(admin, input.data);
  if (!result.ok) return result;
  if (result.stockChanged) updateTag("products");
  // Баримтыг үлдсэн дүнтэй тааруулна (бүтнээр нь цуцлаад, хэсэгчилсэн бол үлдсэнээр дахин гаргана).
  after(() => syncReceipt(input.data.orderId, { verify: verifyClient() }, "admin"));
  refresh();
  return { ok: true };
}

export async function setStockAction(raw: { variantId: number; expected: number; next: number }): Promise<StockResult> {
  await requireAdmin("/admin/inventory");
  const input = z.object({ variantId: z.int().positive(), expected: z.int().min(0), next: z.int().min(0).max(100_000) }).safeParse(raw);
  if (!input.success) return { ok: false, error: "Нөөц 0-ээс 100,000 хоорондын бүхэл тоо байна." };
  const result = await setStock(input.data.variantId, input.data.expected, input.data.next);
  if (result.ok) updateTag("products");
  return result;
}

const RECEIPT_MESSAGE: Partial<Record<ReceiptOutcome["state"], string>> = {
  disabled: "eBarimt унтраалттай байна (EBARIMT_ENABLED).",
  not_needed: "Энэ захиалгад баримт шаардлагагүй.",
  issued: "Баримт захиалгын дүнтэй таарсан байна.",
  pending: "Баримт гаргаж байна. Хэдэн минутын дараа дахин шалгана уу.",
  unknown: "Баримт гарсан эсэх тодорхойгүй. Хэдэн минутын дараа ижил түлхүүрээр дахин оролдоно.",
  stale: "24 цагаас илүү тодорхойгүй байна. eBarimt-ийн порталаас гараар шалгана уу.",
};

export async function retryReceiptAction(raw: { orderId: number }): Promise<ActionResult> {
  await requireAdmin("/admin/orders");
  const input = z.object({ orderId }).safeParse(raw);
  if (!input.success) return BAD_INPUT;
  const outcome = await syncReceipt(input.data.orderId, { verify: verifyClient(), enabled: env.EBARIMT_ENABLED }, "admin");
  refresh();
  if (outcome.state === "failed") return { ok: false, error: `eBarimt алдаа: ${outcome.code ?? "тодорхойгүй"}` };
  return { ok: true, message: RECEIPT_MESSAGE[outcome.state] ?? "Дууслаа." };
}

const EMAIL_RESULT = { sent: "И-мэйлийг илгээлээ.", pending: "Түр алдаа гарлаа, дараа дахин оролдоно." } as const;

/** Илгээсний дараах бодит төлөвөөр хариулна: "илгээлээ" гэж худлаа хэлэхгүй. */
async function emailOutcome(id: number): Promise<ActionResult> {
  await flushEmails();
  refresh();
  const row = await emailRow(id);
  if (!row) return { ok: false, error: "И-мэйл олдсонгүй." };
  if (row.status === "sent") return { ok: true, message: EMAIL_RESULT.sent };
  if (row.status === "skipped") return { ok: false, error: `Илгээгдсэнгүй: ${row.error ?? "алгассан"}` };
  if (row.status === "pending") return { ok: false, error: `${EMAIL_RESULT.pending} ${row.error ?? ""}`.trim() };
  return { ok: false, error: `Илгээж чадсангүй: ${row.error ?? "тодорхойгүй алдаа"}` };
}

export async function resendConfirmationAction(raw: { orderId: number }): Promise<ActionResult> {
  await requireAdmin("/admin/orders");
  const input = z.object({ orderId }).safeParse(raw);
  if (!input.success) return BAD_INPUT;
  const queued = await resendConfirmation(input.data.orderId);
  return queued.ok ? emailOutcome(queued.id) : queued;
}

export async function retryEmailAction(raw: { id: number }): Promise<ActionResult> {
  await requireAdmin("/admin/orders");
  const input = z.object({ id: z.int().positive().max(2_147_483_647) }).safeParse(raw);
  if (!input.success) return BAD_INPUT;
  if (!(await retryEmail(input.data.id))) return { ok: false, error: "Зөвхөн амжилтгүй эсвэл алгассан и-мэйлийг дахин оролдоно." };
  return emailOutcome(input.data.id);
}
