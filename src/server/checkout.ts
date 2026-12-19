"use server";

import { and, eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import { checkoutSchema } from "@/lib/checkout";
import { env } from "@/lib/env";
import { isMockPayments, verifyClient } from "@/lib/verifymn";
import { mockClient } from "@/lib/verifymn/mock";
import { findCart } from "./cart-data";
import { syncReceipt, type ReceiptOutcome } from "./ebarimt";
import { latestPayment, releaseOrder, tryCheckPayment } from "./payments";
import { placeOrder, placeTestOrder } from "./place-order";
import { allow } from "./rate-limit";

// "use server": export бүр гаднаас дуудаж болно. Нэвтрэлт, эзэмшлийг функц бүр өөрөө шалгана.

export type CheckoutState = { error?: string; fields?: Record<string, string> };

const TOO_MANY = "Хэт олон оролдлого хийлээ. Хэдэн минутын дараа дахин оролдоно уу.";
const deps = () => ({ verify: verifyClient(), appUrl: env.NEXT_PUBLIC_APP_URL });

export async function startCheckout(_previous: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const user = await requireUser("/checkout");
  const parsed = checkoutSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  if (!(await allow(`checkout:${user.id}`, 10, 600))) return { error: TOO_MANY };

  await findCart(false); // зочны сагс нэгтгэгдээгүй бол энд нэгтгэнэ
  const placed = await placeOrder(user, parsed.data, deps());
  updateTag("products"); // нөөц өөрчлөгдсөн
  if (!placed.ok) return { error: placed.error };
  redirect(`/checkout/pay/${placed.orderId}`);
}

const orderIdSchema = z.int().positive().max(2_147_483_647);

async function myPendingOrder(orderId: number, userId: string) {
  const [order] = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.id, orderIdSchema.parse(orderId)), eq(s.orders.userId, userId), eq(s.orders.status, "pending")));
  return order;
}

export async function cancelOrder(orderId: number) {
  const user = await requireUser();
  const order = await myPendingOrder(orderId, user.id);
  if (!order) redirect(`/account/orders/${orderIdSchema.parse(orderId)}`);
  // Цуцлахын өмнө төлөгдсөн эсэхийг асууна.
  const payment = await latestPayment(order.id);
  if (payment?.status === "open" && (await tryCheckPayment(payment.id, "poll", verifyClient()))?.status === "paid") redirect(`/checkout/success?order=${order.id}`);
  await releaseOrder(order.id, "Хэрэглэгч цуцалсан", "Хэрэглэгч");
  updateTag("products");
  redirect(`/checkout/cancel?order=${order.id}`);
}

/** Зөвхөн mock горим: «төлсөн» болгоод callback-тай ижил замаар шалгана. */
export async function simulatePayment(orderId: number) {
  if (!isMockPayments) throw new Error("Mock горим биш");
  const user = await requireUser();
  const [order] = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.id, orderIdSchema.parse(orderId)), eq(s.orders.userId, user.id)));
  const payment = order && (await latestPayment(order.id));
  if (!payment?.invoiceId) return;
  const mock = mockClient();
  mock.pay(payment.invoiceId, payment.amountMnt);
  await tryCheckPayment(payment.id, "callback", mock);
  updateTag("products");
}

export async function createTestOrder(): Promise<CheckoutState> {
  const admin = await requireAdmin("/admin");
  if (!(await allow(`test-order:${admin.id}`, 5, 600))) return { error: TOO_MANY };
  const placed = await placeTestOrder(admin, deps());
  if (!placed.ok) return { error: placed.error };
  redirect(`/checkout/pay/${placed.orderId}`);
}

/**
 * Төлсөн хэрэглэгчийн хүсэлтийн дотор eBarimt баримт гаргаж, сугалаа, QR-г шууд буцаана.
 * Verify.MN-ийн журмаар эдгээрийг хадгалахгүй: зөвхөн энэ хариунд ирнэ.
 */
export async function issueMyReceipt(orderId: number): Promise<Pick<ReceiptOutcome, "state" | "lottery" | "qrData">> {
  const user = await requireUser();
  const [order] = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.id, orderIdSchema.parse(orderId)), eq(s.orders.userId, user.id)));
  if (!order || !(await allow(`receipt:${user.id}`, 10, 600))) return { state: "not_needed" };
  const { state, lottery, qrData } = await syncReceipt(order.id, { verify: verifyClient() }, "customer");
  return { state, lottery, qrData };
}
