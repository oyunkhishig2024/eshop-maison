import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { QPAY_FEE_RATE } from "@/lib/constants";
import type { Cell } from "@/lib/csv";
import { nextFulfillment, ORDER_TABS, refundLeft, type OrderTab } from "@/lib/order-state";
import { orderNumber } from "@/lib/orders";

// Админы уншилт. Функц бүр requireAdmin()-ийг өөрөө дуудна (хуудас дуудсан ч дахин шалгана).

export const PAGE_SIZE = 25;
export const INVENTORY_PAGE_SIZE = 50;

/** Орлого тооцох төлөвүүд: нэг удаа төлөгдсөн захиалга. */
const REVENUE_STATUSES = sql.raw("('paid', 'processing', 'shipped', 'delivered', 'partially_refunded', 'refunded')");
/** Төлөгдсөн огноо: `paid` event-ийн цаг, байхгүй бол үүсгэсэн цаг. */
const PAID_AT = sql.raw("coalesce((select min(e.created_at) from order_events e where e.order_id = o.id and e.status = 'paid'), o.created_at)");
const UB = "Asia/Ulaanbaatar";

const num = (value: unknown) => Number(value ?? 0);

/** Улаанбаатарын өнөөдрийн огноо (YYYY-MM-DD). UTC+8, зуны цаггүй. */
export const todayUb = (now = Date.now()) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);

/* ---------- Самбар ---------- */

export type Issue = { kind: "refund_needed" | "amount_mismatch" | "invoice_failed" | "ebarimt" | "callback" | "email"; title: string; detail: string; orderId?: number; at: Date };

export async function getDashboard() {
  await requireAdmin("/admin");

  const [periods, daily, top, lowCount, low, latest, issues] = await Promise.all([
    db.execute<{ period: "current" | "previous"; revenue: string; orders: number }>(sql`
      select case when ${PAID_AT} >= now() - interval '30 days' then 'current' else 'previous' end as period,
             coalesce(sum(o.total_mnt - o.refunded_mnt), 0)::bigint as revenue, count(*)::int as orders
      from orders o
      where o.is_test = false and o.status in ${REVENUE_STATUSES} and o.total_mnt - o.refunded_mnt > 0 and ${PAID_AT} >= now() - interval '60 days'
      group by 1`),
    db.execute<{ day: string; revenue: string; orders: number }>(sql`
      select to_char((${PAID_AT} at time zone ${UB})::date, 'YYYY-MM-DD') as day,
             sum(o.total_mnt - o.refunded_mnt)::bigint as revenue, count(*)::int as orders
      from orders o
      where o.is_test = false and o.status in ${REVENUE_STATUSES} and o.total_mnt - o.refunded_mnt > 0 and ${PAID_AT} >= now() - interval '91 days'
      group by 1 order by 1`),
    db.execute<{ name: string; units: number; revenue: string }>(sql`
      select i.name, sum(i.qty)::int as units, sum(i.unit_price_mnt::bigint * i.qty)::bigint as revenue
      from order_items i join orders o on o.id = i.order_id
      where o.is_test = false and o.status in ${REVENUE_STATUSES} and ${PAID_AT} >= now() - interval '30 days'
      group by i.name order by revenue desc limit 5`),
    db.execute<{ n: number }>(sql`select count(*)::int as n from product_variants v join products p on p.id = v.product_id where p.status = 'active' and v.stock <= v.low_stock_threshold`),
    db.execute<{ id: number; sku: string; color: string | null; size: string | null; stock: number; threshold: number; name: string }>(sql`
      select v.id, v.sku, v.color, v.size, v.stock, v.low_stock_threshold as threshold, p.name
      from product_variants v join products p on p.id = v.product_id
      where p.status = 'active' and v.stock <= v.low_stock_threshold order by v.stock, p.name, v.id limit 8`),
    db.execute<{ id: number; created_at: Date; status: s.OrderStatus; total_mnt: number; name: string | null }>(sql`
      select o.id, o.created_at, o.status, o.total_mnt, o.shipping_address->>'name' as name
      from orders o
      where o.is_test = false and (o.status in ${REVENUE_STATUSES}
        or exists (select 1 from payments p where p.order_id = o.id and p.status = 'paid_needs_refund'))
      order by o.created_at desc, o.id desc limit 6`),
    getIssues(),
  ]);

  const period = (name: "current" | "previous") => {
    const row = periods.rows.find((r) => r.period === name);
    return { revenue: num(row?.revenue), orders: row?.orders ?? 0 };
  };
  const current = period("current");
  const previous = period("previous");
  const aov = (p: { revenue: number; orders: number }) => (p.orders ? Math.round(p.revenue / p.orders) : 0);

  // 90 хоногийн өдөр бүр: борлуулалтгүй өдрийг 0-ээр дүүргэнэ.
  const byDay = new Map(daily.rows.map((r) => [r.day, num(r.revenue)]));
  const today = Date.parse(`${todayUb()}T00:00:00Z`);
  const series = Array.from({ length: 90 }, (_, i) => {
    const day = new Date(today - (89 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, revenue: byDay.get(day) ?? 0 };
  });

  return {
    current,
    previous,
    aov: { current: aov(current), previous: aov(previous) },
    series,
    top: top.rows.map((r) => ({ name: r.name, units: r.units, revenue: num(r.revenue) })),
    lowCount: lowCount.rows[0]?.n ?? 0,
    low: low.rows,
    latest: latest.rows.map((r) => ({ id: r.id, createdAt: new Date(r.created_at), status: r.status, totalMnt: r.total_mnt, name: r.name })),
    issues,
  };
}

const OPERATOR_CODES = sql.raw("('UNAUTHORIZED', 'INSUFFICIENT_BALANCE', 'SCOPE_NOT_ALLOWED', 'RESTRICTED', 'IP_NOT_ALLOWED', 'SERVICE_DISABLED', 'SETTINGS_INCOMPLETE', 'ACCOUNT_FROZEN', 'IDEMPOTENCY_CONFLICT')");

/** Админ гараар шийдэх зүйлс: самбар дээр харагдана (ихэнхийг нь админд и-мэйлээр ч мэдэгдэнэ). */
async function getIssues(): Promise<Issue[]> {
  const [refund, mismatch, failed, receipts, events, emails] = await Promise.all([
    db.execute<{ order_id: number; amount_mnt: number; at: Date }>(sql`
      select p.order_id, p.amount_mnt, p.updated_at as at from payments p join orders o on o.id = p.order_id
      where p.status = 'paid_needs_refund' and o.status <> 'refunded' order by p.updated_at desc limit 10`),
    db.execute<{ order_id: number; error: string | null; at: Date }>(sql`
      select p.order_id, p.error, p.updated_at as at from payments p
      where p.status = 'amount_mismatch' and p.updated_at > now() - interval '30 days' order by p.updated_at desc limit 10`),
    db.execute<{ error: string; n: number; at: Date }>(sql`
      select p.error, count(*)::int as n, max(p.updated_at) as at from payments p
      where p.status = 'create_failed' and p.error in ${OPERATOR_CODES} and p.updated_at > now() - interval '48 hours' group by p.error`),
    db.execute<{ order_id: number; status: string; error: string | null; at: Date }>(sql`
      select r.order_id, r.status, r.error, r.created_at as at from ebarimt_receipts r
      where r.status in ('failed', 'result_unknown') or (r.status = 'pending' and r.created_at < now() - interval '1 hour')
      order by r.created_at desc limit 10`),
    db.execute<{ invoice_id: string | null; type: string; error: string | null; at: Date }>(sql`
      select e.invoice_id, e.type, e.error, e.processed_at as at from payment_events e
      where e.error is not null and e.processed_at > now() - interval '7 days' order by e.processed_at desc limit 5`),
    // Бодитоор илгээгдээгүй (түр алдаагаар дахин оролдох гэж буй, эсвэл эцсийн алдаа) и-мэйл. Туршилтын хаягаар алгассан нь орохгүй.
    db.execute<{ order_id: number | null; kind: string; error: string | null; at: Date }>(sql`
      select l.order_id, l.kind, l.error, l.updated_at as at from email_log l
      where l.status = 'failed' and l.updated_at > now() - interval '7 days' order by l.updated_at desc limit 5`),
  ]);
  const issues: Issue[] = [
    ...refund.rows.map((r) => ({ kind: "refund_needed" as const, title: `${orderNumber(r.order_id)}: төлбөр орсон, бараа дууссан`, detail: "Мөнгийг буцааж, буцаалтыг бүртгэнэ үү.", orderId: r.order_id, at: new Date(r.at) })),
    ...mismatch.rows.map((r) => ({ kind: "amount_mismatch" as const, title: `${orderNumber(r.order_id)}: төлсөн дүн зөрсөн`, detail: r.error ?? "Банкны гүйлгээг гараар шалгана уу.", orderId: r.order_id, at: new Date(r.at) })),
    ...failed.rows.map((r) => ({ kind: "invoice_failed" as const, title: `Нэхэмжлэх үүсгэж чадсангүй (${r.error}) × ${r.n}`, detail: "Verify.MN-ийн түлхүүр, үлдэгдэл, тохиргоог шалгана уу.", at: new Date(r.at) })),
    ...receipts.rows.map((r) => ({
      kind: "ebarimt" as const,
      title: `${orderNumber(r.order_id)}: eBarimt баримт ${r.status === "failed" ? "гарсангүй" : "тодорхойгүй"}`,
      detail: r.error ?? "Захиалгын хуудаснаас дахин оролдоно уу.",
      orderId: r.order_id,
      at: new Date(r.at),
    })),
    ...emails.rows.map((r) => ({ kind: "email" as const, title: `${r.order_id ? `${orderNumber(r.order_id)}: ` : ""}и-мэйл илгээгдсэнгүй (${r.kind})`, detail: r.error ?? "Захиалгын хуудаснаас дахин оролдоно уу.", orderId: r.order_id ?? undefined, at: new Date(r.at) })),
    ...events.rows.map((r) => ({ kind: "callback" as const, title: `Төлбөрийн шалгалт алдаатай: ${r.type}`, detail: r.error ?? "", at: new Date(r.at) })),
  ];
  return issues.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/* ---------- Захиалгын жагсаалт ---------- */

const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Төлбөр хүлээж буй болон мөнгөгүй цуцлагдсан оролдлогыг "Бүгд"-ээс нууна. */
const neverPaid = sql`(${s.orders.status} = 'pending' or (${s.orders.status} = 'cancelled'
  and not exists (select 1 from payments p where p.order_id = ${s.orders.id} and p.status in ('paid', 'paid_needs_refund'))))`;

export async function listOrders(input: { tab: OrderTab; q: string; page: number }) {
  await requireAdmin("/admin/orders");
  const tab = ORDER_TABS.find((t) => t.key === input.tab) ?? ORDER_TABS[0];
  const term = input.q.trim().slice(0, 80);
  const orderNo = /^(?:ord-?)?(\d{1,9})$/i.exec(term);
  const like = `%${escapeLike(term)}%`;
  const search = term
    ? or(orderNo ? eq(s.orders.id, Number(orderNo[1])) : undefined, ilike(s.orders.email, like), ilike(s.orders.phone, like), sql`${s.orders.shippingAddress}->>'name' ilike ${like}`)
    : undefined;
  const where = and(tab.statuses ? inArray(s.orders.status, [...tab.statuses]) : sql`not ${neverPaid}`, search);

  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: s.orders.id,
        createdAt: s.orders.createdAt,
        status: s.orders.status,
        totalMnt: s.orders.totalMnt,
        refundedMnt: s.orders.refundedMnt,
        isTest: s.orders.isTest,
        email: s.orders.email,
        name: sql<string | null>`${s.orders.shippingAddress}->>'name'`,
        needsRefund: sql<boolean>`exists (select 1 from payments p where p.order_id = ${s.orders.id} and p.status = 'paid_needs_refund') and ${s.orders.status} = 'cancelled'`,
      })
      .from(s.orders)
      .where(where)
      .orderBy(desc(s.orders.createdAt), desc(s.orders.id))
      .limit(PAGE_SIZE)
      .offset((Math.max(1, input.page) - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(s.orders).where(where),
  ]);
  return { rows, total: total.n, pages: Math.max(1, Math.ceil(total.n / PAGE_SIZE)) };
}

/* ---------- Захиалгын дэлгэрэнгүй ---------- */

export async function getAdminOrder(rawId: string) {
  await requireAdmin(`/admin/orders/${encodeURIComponent(rawId)}`);
  if (!/^\d{1,9}$/.test(rawId)) return undefined;
  const id = Number(rawId);
  const [order] = await db.select().from(s.orders).where(eq(s.orders.id, id));
  if (!order) return undefined;
  const [items, events, payments, refunds, receipts] = await Promise.all([
    db.select().from(s.orderItems).where(eq(s.orderItems.orderId, id)).orderBy(asc(s.orderItems.id)),
    db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, id)).orderBy(asc(s.orderEvents.id)),
    db.select().from(s.payments).where(eq(s.payments.orderId, id)).orderBy(desc(s.payments.id)),
    db.select().from(s.refunds).where(eq(s.refunds.orderId, id)).orderBy(desc(s.refunds.id)),
    db
      .select({ id: s.ebarimtReceipts.id, status: s.ebarimtReceipts.status, ddtd: s.ebarimtReceipts.ddtd, amountMnt: s.ebarimtReceipts.amountMnt, vatMnt: s.ebarimtReceipts.vatMnt, issuedAt: s.ebarimtReceipts.issuedAt, createdAt: s.ebarimtReceipts.createdAt, error: s.ebarimtReceipts.error })
      .from(s.ebarimtReceipts)
      .where(eq(s.ebarimtReceipts.orderId, id))
      .orderBy(desc(s.ebarimtReceipts.id)),
  ]);
  const needsRefund = payments.some((p) => p.status === "paid_needs_refund");
  return { order, items, events, payments, refunds, receipts, next: nextFulfillment(order.status, events.map((e) => e.status)), needsRefund, left: refundLeft(order) };
}

/* ---------- Нөөц ---------- */

export async function listInventory(input: { q: string; low: boolean; page: number }) {
  await requireAdmin("/admin/inventory");
  const term = input.q.trim().slice(0, 80);
  const like = `%${escapeLike(term)}%`;
  const conditions: (SQL | undefined)[] = [
    term ? or(ilike(s.products.name, like), ilike(s.productVariants.sku, like)) : undefined,
    input.low ? sql`${s.productVariants.stock} <= ${s.productVariants.lowStockThreshold}` : undefined,
  ];
  const where = and(...conditions);
  const base = db.select({ n: count() }).from(s.productVariants).innerJoin(s.products, eq(s.products.id, s.productVariants.productId)).where(where);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: s.productVariants.id,
        productName: s.products.name,
        productStatus: s.products.status,
        sku: s.productVariants.sku,
        color: s.productVariants.color,
        size: s.productVariants.size,
        stock: s.productVariants.stock,
        threshold: s.productVariants.lowStockThreshold,
      })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(where)
      .orderBy(asc(s.products.name), asc(s.productVariants.position), asc(s.productVariants.id))
      .limit(INVENTORY_PAGE_SIZE)
      .offset((Math.max(1, input.page) - 1) * INVENTORY_PAGE_SIZE),
    base,
  ]);
  return { rows, total: total.n, pages: Math.max(1, Math.ceil(total.n / INVENTORY_PAGE_SIZE)) };
}

/* ---------- CSV ---------- */

export type ExportKind = "orders" | "refunds";
const range = (from: string, to: string) => ({
  start: sql`(${from}::date)::timestamp at time zone ${UB}`,
  end: sql`((${to}::date + 1)::timestamp) at time zone ${UB}`,
});
const ub = (column: SQL) => sql`to_char(${column} at time zone ${UB}, 'YYYY-MM-DD HH24:MI:SS')`;

/** Өдөр тутмын тулгалт. `from`, `to`: Улаанбаатарын YYYY-MM-DD (хоёулаа орно). Туршилтын захиалга орохгүй. */
export async function exportRows(kind: ExportKind, from: string, to: string): Promise<{ header: string[]; rows: Cell[][] }> {
  await requireAdmin("/admin/orders");
  const { start, end } = range(from, to);

  if (kind === "refunds") {
    const { rows } = await db.execute<{ created_at: string; order_id: number; amount_mnt: number; method: string; bank_reference: string; reason: string; created_by: string }>(sql`
      select ${ub(sql`r.created_at`)} as created_at, r.order_id, r.amount_mnt, r.method, r.bank_reference, r.reason, r.created_by
      from refunds r join orders o on o.id = r.order_id
      where o.is_test = false and r.created_at >= ${start} and r.created_at < ${end} order by r.created_at, r.id`);
    return {
      header: ["refunded_at", "order", "amount_mnt", "method", "bank_reference", "reason", "recorded_by"],
      rows: rows.map((r) => [r.created_at, orderNumber(r.order_id), r.amount_mnt, r.method, r.bank_reference, r.reason, r.created_by]),
    };
  }

  const { rows } = await db.execute<{
    id: number; paid_at: string; status: string; name: string | null; email: string; phone: string; subtotal_mnt: number; shipping_mnt: number; tax_mnt: number; total_mnt: number; refunded_mnt: number;
    invoice_id: string | null; refund_refs: string | null; ddtd: string | null; ebarimt_status: string | null; ebarimt_amount: number | null; recipient: s.EbarimtRecipient | null;
  }>(sql`
    select o.id, ${ub(PAID_AT)} as paid_at, o.status, o.shipping_address->>'name' as name, o.email, o.phone,
      o.subtotal_mnt, o.shipping_mnt, o.tax_mnt, o.total_mnt, o.refunded_mnt,
      (select p.invoice_id from payments p where p.order_id = o.id and p.status in ('paid', 'paid_needs_refund') order by p.id desc limit 1) as invoice_id,
      (select string_agg(r.bank_reference, ' | ' order by r.id) from refunds r where r.order_id = o.id) as refund_refs,
      (select r.ddtd from ebarimt_receipts r where r.order_id = o.id and r.status = 'issued' order by r.id desc limit 1) as ddtd,
      (select r.status from ebarimt_receipts r where r.order_id = o.id order by r.id desc limit 1) as ebarimt_status,
      (select r.amount_mnt from ebarimt_receipts r where r.order_id = o.id and r.status = 'issued' order by r.id desc limit 1) as ebarimt_amount,
      o.ebarimt_recipient as recipient
    from orders o
    where o.is_test = false and o.status in ${REVENUE_STATUSES} and ${PAID_AT} >= ${start} and ${PAID_AT} < ${end}
    order by ${PAID_AT}, o.id`);
  return {
    header: [
      "order", "paid_at", "status", "customer", "email", "phone", "subtotal_mnt", "shipping_mnt", "vat_mnt", "total_mnt", "qpay_invoice_id",
      "qpay_fee_estimate_mnt", "bank_deposit_estimate_mnt", "refunded_mnt", "refund_references", "ebarimt_recipient", "ebarimt_status", "ebarimt_ddtd", "ebarimt_amount_mnt",
    ],
    rows: rows.map((r) => {
      const fee = Math.round(r.total_mnt * QPAY_FEE_RATE);
      const recipient = r.recipient?.type === "organization" ? `organization ${r.recipient.customerRegNo}` : r.recipient?.consumerNo ? `citizen ${r.recipient.consumerNo}` : "citizen";
      return [orderNumber(r.id), r.paid_at, r.status, r.name, r.email, r.phone, r.subtotal_mnt, r.shipping_mnt, r.tax_mnt, r.total_mnt, r.invoice_id, fee, r.total_mnt - fee, r.refunded_mnt, r.refund_refs, recipient, r.ebarimt_status, r.ddtd, r.ebarimt_amount];
    }),
  };
}
