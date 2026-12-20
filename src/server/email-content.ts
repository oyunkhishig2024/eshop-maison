import "server-only";
import { asc, eq } from "drizzle-orm";
import type { ReactElement } from "react";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { EmailKind } from "@/db/schema";
import { AdminAlert, OrderConfirmation, OrderDelivered, OrderRefunded, OrderShipped } from "@/emails/order-emails";
import type { EmailOrder } from "@/emails/types";
import { STORE_NAME } from "@/lib/constants";
import { env } from "@/lib/env";
import { orderNumber } from "@/lib/orders";
import { formatDate } from "@/lib/utils";

export type EmailContent = { to: "customer" | "admin"; recipient?: string; subject: string; element: ReactElement };
type Row = { kind: EmailKind; ref: string; orderId: number | null };

const appUrl = () => (env.NEXT_PUBLIC_APP_URL as string).replace(/\/$/, "");
const absolute = (url: string) => (url.startsWith("http") ? url : `${appUrl()}${url.startsWith("/") ? "" : "/"}${url}`);

async function loadOrder(orderId: number) {
  const [order] = await db.select().from(s.orders).where(eq(s.orders.id, orderId));
  if (!order) return null;
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, orderId)).orderBy(asc(s.orderItems.id));
  const a = order.shippingAddress;
  const view: EmailOrder = {
    number: orderNumber(order.id),
    date: formatDate(order.createdAt),
    appUrl: appUrl(),
    orderUrl: `${appUrl()}/account/orders/${order.id}`,
    items: items.map((i) => ({ name: i.name, options: i.options, qty: i.qty, unitPriceMnt: i.unitPriceMnt, imageUrl: absolute(i.imageUrl) })),
    subtotalMnt: order.subtotalMnt,
    shippingMnt: order.shippingMnt,
    totalMnt: order.totalMnt,
    taxMnt: order.taxMnt,
    shippingMethod: order.shippingMethod === "express" ? "шуурхай" : "стандарт",
    address: { name: a.name, phone: a.phone, lines: [a.city, a.district, `${a.khoroo}-р хороо`, a.detail].filter(Boolean).join(", ") },
  };
  return { order, view };
}

const adminOrderUrl = (orderId: number) => `${appUrl()}/admin/orders/${orderId}`;
const alert = (subject: string, title: string, lines: string[], link?: { href: string; label: string }): EmailContent => ({
  to: "admin",
  subject: `[${STORE_NAME}] ${subject}`,
  element: AdminAlert({ appUrl: appUrl(), title, lines, link }),
});

/** email_log мөрийн агуулга. Захиалга устсан бол null. */
export async function buildEmail(row: Row): Promise<EmailContent | null> {
  switch (row.kind) {
    case "confirmation":
    case "shipped":
    case "delivered":
    case "refunded": {
      if (row.orderId === null) return null;
      const loaded = await loadOrder(row.orderId);
      if (!loaded) return null;
      const { order, view } = loaded;
      const base = { to: "customer" as const, recipient: order.email };
      if (row.kind === "confirmation") return { ...base, subject: `Захиалга баталгаажлаа · ${view.number}`, element: OrderConfirmation({ order: view }) };
      if (row.kind === "shipped") return { ...base, subject: `Захиалга хүргэлтэд гарлаа · ${view.number}`, element: OrderShipped({ order: view, carrier: order.carrier, trackingNumber: order.trackingNumber }) };
      if (row.kind === "delivered") return { ...base, subject: `Захиалга хүргэгдлээ · ${view.number}`, element: OrderDelivered({ order: view }) };
      const refundId = Number(/^refund:(\d+)/.exec(row.ref)?.[1]);
      const [refund] = Number.isInteger(refundId) ? await db.select().from(s.refunds).where(eq(s.refunds.id, refundId)) : [];
      if (!refund) return null;
      const full = order.refundedMnt >= order.totalMnt;
      return {
        ...base,
        subject: `${full ? "Буцаалт хийгдлээ" : "Хэсэгчилсэн буцаалт хийгдлээ"} · ${view.number}`,
        element: OrderRefunded({ order: view, amountMnt: refund.amountMnt, refundedMnt: order.refundedMnt, full }),
      };
    }
    case "low_stock": {
      if (row.orderId === null) return null;
      const low = await db
        .select({ name: s.products.name, color: s.productVariants.color, size: s.productVariants.size, sku: s.productVariants.sku, stock: s.productVariants.stock, threshold: s.productVariants.lowStockThreshold })
        .from(s.orderItems)
        .innerJoin(s.productVariants, eq(s.productVariants.id, s.orderItems.variantId))
        .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
        .where(eq(s.orderItems.orderId, row.orderId));
      const lines = low
        .filter((v) => v.stock <= v.threshold)
        .map((v) => `${v.name}${[v.color, v.size].filter(Boolean).length ? ` (${[v.color, v.size].filter(Boolean).join(", ")})` : ""} · ${v.sku}: ${v.stock === 0 ? "дууслаа" : `${v.stock} ширхэг үлдлээ`}`);
      if (!lines.length) return null; // дараа нь нөөц нэмэгдсэн: илгээх шаардлагагүй
      return alert("Бараа дуусах дөхлөө", "Бараа дуусах дөхлөө", [`${orderNumber(row.orderId)} захиалгын дараа:`, ...lines], { href: `${appUrl()}/admin/inventory`, label: "Нөөц харах" });
    }
    case "refund_needed":
      return alert(`${orderNumber(row.orderId ?? 0)}: буцаалт шаардлагатай`, "Төлбөр орсон ч бараа дууссан", [`${orderNumber(row.orderId ?? 0)} захиалгын төлбөр орсон боловч нөөц хүрэлцэхгүй байна.`, "Мөнгийг банкаар буцааж, буцаалтыг админд бүртгэнэ үү."], row.orderId ? { href: adminOrderUrl(row.orderId), label: "Захиалга нээх" } : undefined);
    case "amount_mismatch":
      return alert(`${orderNumber(row.orderId ?? 0)}: төлсөн дүн зөрсөн`, "Төлсөн дүн зөрсөн", [`${orderNumber(row.orderId ?? 0)} захиалгын төлсөн дүн нэхэмжлэхээс өөр байна. Захиалгыг төлөгдсөн гэж тооцоогүй.`, "Банкны гүйлгээг гараар шалгана уу."], row.orderId ? { href: adminOrderUrl(row.orderId), label: "Захиалга нээх" } : undefined);
    case "invoice_failed": {
      const code = row.ref.split(":")[0];
      return alert(`QPay нэхэмжлэх үүсгэж чадсангүй (${code})`, "Нэхэмжлэх үүсгэж чадсангүй", [`Verify.MN алдаа буцаалаа: ${code}. Худалдан авагчид төлбөр хийж чадахгүй байна.`, "Verify.MN-ийн түлхүүр, үлдэгдэл, тохиргоог шалгана уу."], { href: `${appUrl()}/admin`, label: "Самбар нээх" });
    }
  }
}

