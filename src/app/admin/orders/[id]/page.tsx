import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CancelOrderButton } from "@/components/admin/cancel-order-button";
import { EmailButton } from "@/components/admin/email-actions";
import { FulfillmentCard } from "@/components/admin/fulfillment-card";
import { ReceiptButton } from "@/components/admin/receipt-button";
import { RefundDialog } from "@/components/admin/refund-dialog";
import { OrderStatusBadge } from "@/components/admin/status-badge";
import { AddressLines, OrderItems, OrderTotals } from "@/components/account/order";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { canRefund, PAYMENT_STATUS_LABEL } from "@/lib/order-state";
import { orderNumber } from "@/lib/orders";
import { formatDateTime, formatMnt } from "@/lib/utils";
import { getAdminOrder } from "@/server/admin";
import { emailsOfOrder } from "@/server/email";

export const metadata: Metadata = { title: "Захиалгын дэлгэрэнгүй" };

export default function AdminOrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <Link href="/admin/orders" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
        ← Захиалгууд
      </Link>
      <Suspense fallback={<Skeleton className="h-[32rem] w-full rounded-2xl" />}>
        <Order params={params} />
      </Suspense>
    </main>
  );
}

const Card = ({ title, id, children }: { title: string; id: string; children: React.ReactNode }) => (
  <section className="bg-card rounded-2xl border p-5" aria-labelledby={id}>
    <h2 id={id} className="font-heading mb-3 text-xl">
      {title}
    </h2>
    {children}
  </section>
);

const EMAIL_KIND_LABEL = {
  confirmation: "Баталгаажуулах",
  shipped: "Хүргэлтэд гарсан",
  delivered: "Хүргэгдсэн",
  refunded: "Буцаалт",
  low_stock: "Бага үлдэгдэл (админ)",
  refund_needed: "Буцаалт шаардлагатай (админ)",
  amount_mismatch: "Дүн зөрсөн (админ)",
  invoice_failed: "Нэхэмжлэх алдаа (админ)",
} as const;
const EMAIL_STATUS_LABEL = { pending: "Хүлээгдэж буй", sending: "Илгээж байна", sent: "Илгээсэн", failed: "Амжилтгүй", skipped: "Илгээгээгүй" } as const;

const RECEIPT_LABEL = { pending: "Гаргаж байна", issued: "Гарсан", result_unknown: "Тодорхойгүй", failed: "Амжилтгүй", returned: "Цуцлагдсан" } as const;

async function Order({ params }: { params: PageProps<"/admin/orders/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/orders/${encodeURIComponent(id)}`);
  const data = await getAdminOrder(id);
  if (!data) notFound();
  const { order, items, events, payments, refunds, receipts, next, needsRefund, left } = data;
  const emails = await emailsOfOrder(order.id);
  const wasPaid = events.some((e) => e.status === "paid");

  const paid = payments.find((p) => p.status === "paid" || p.status === "paid_needs_refund");
  const refundable = canRefund(order.status, paid?.status) && left > 0;
  const cancelledRefund = order.status === "cancelled";
  const inFulfillment = ["paid", "processing", "shipped", "delivered"].includes(order.status) || (order.status === "partially_refunded" && next !== null);
  const shipped = events.some((e) => e.status === "shipped") && order.status !== "refunded";
  const recipient = order.ebarimtRecipient;
  const lastReceipt = receipts[0];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-3xl font-medium tracking-tight">{orderNumber(order.id)}</h1>
        <OrderStatusBadge status={order.status} />
        {order.isTest && <Badge variant="outline">Туршилт</Badge>}
        <span className="text-muted-foreground text-sm">{formatDateTime(order.createdAt)}</span>
      </div>

      {needsRefund && (
        <p role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950/30">
          Төлбөр орсон боловч бараа дууссан тул захиалга цуцлагдсан. Хэрэглэгчид мөнгийг буцааж, доорх «Буцаалт бүртгэх» товчоор бүртгэнэ үү.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card title="Бараа" id="items-title">
            <OrderItems items={items} />
            <div className="mt-4 border-t pt-4">
              <OrderTotals order={order} />
            </div>
          </Card>

          {inFulfillment && <FulfillmentCard orderId={order.id} next={next} shipped={shipped} carrier={order.carrier} trackingNumber={order.trackingNumber} />}

          {order.status === "pending" && (
            <Card title="Төлбөр хүлээж байна" id="pending-title">
              <p className="text-muted-foreground mb-4 text-sm">Хэрэглэгч төлөөгүй байна. Нөөц {order.holdExpiresAt ? `${formatDateTime(order.holdExpiresAt)} хүртэл` : ""} хадгалагдана. Төлбөрийг зөвхөн Verify.MN-ээр баталгаажуулна, гараар «төлөгдсөн» болгох боломжгүй.</p>
              <CancelOrderButton orderId={order.id} />
            </Card>
          )}

          {(refundable || refunds.length > 0) && (
            <Card title="Буцаалт" id="refund-title">
              {refunds.length > 0 && (
                <ul className="mb-4 divide-y text-sm">
                  {refunds.map((r) => (
                    <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2 first:pt-0">
                      <span>
                        {r.method} · {r.bankReference}
                        <span className="text-muted-foreground block">
                          {r.reason} · {r.createdBy} · {formatDateTime(r.createdAt)}
                        </span>
                      </span>
                      <span className="tabular-nums">−{formatMnt(r.amountMnt)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {refundable ? (
                <RefundDialog
                  orderId={order.id}
                  left={left}
                  fullOnly={cancelledRefund}
                  defaultRestock={order.status === "paid" || order.status === "processing"}
                  items={items.map((i) => ({ id: i.id, name: i.name, options: i.options, qty: i.qty, restockable: i.qty - i.restockedQty }))}
                />
              ) : (
                <p className="text-muted-foreground text-sm">Буцаах үлдэгдэл алга.</p>
              )}
            </Card>
          )}

          <Card title="Үйл явдлын түүх" id="events-title">
            <ol className="space-y-3 text-sm">
              {[...events].reverse().map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="bg-border mt-1.5 size-2 shrink-0 rounded-full" aria-hidden />
                  <span>
                    <OrderStatusBadge status={e.status} />
                    <span className="text-muted-foreground ml-2 text-xs">
                      {formatDateTime(e.createdAt)} · {e.actor}
                    </span>
                    {e.note && <span className="block pt-1">{e.note}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Хэрэглэгч" id="customer-title">
            <AddressLines address={order.shippingAddress} />
            <p className="text-muted-foreground mt-3 text-sm break-all">{order.email}</p>
            <p className="text-muted-foreground mt-1 text-sm">{order.shippingMethod === "express" ? "Шуурхай хүргэлт" : "Стандарт хүргэлт"}</p>
          </Card>

          <Card title="Төлбөр" id="payments-title">
            {payments.length === 0 ? (
              <p className="text-muted-foreground text-sm">Төлбөрийн оролдлого алга{order.isTest ? "" : " (жишиг өгөгдөл байж болно)"}.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {payments.map((p) => (
                  <li key={p.id}>
                    <span className="flex justify-between gap-2">
                      <span className="font-medium">{PAYMENT_STATUS_LABEL[p.status]}</span>
                      <span className="tabular-nums">{formatMnt(p.amountMnt)}</span>
                    </span>
                    <span className="text-muted-foreground block text-xs break-all">
                      {p.invoiceId ?? "нэхэмжлэх үүсээгүй"}
                      {p.paidAt && ` · ${formatDateTime(p.paidAt)}`}
                    </span>
                    {p.error && <span className="text-destructive block text-xs">{p.error}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="И-мэйл" id="emails-title">
            {emails.length === 0 ? (
              <p className="text-muted-foreground text-sm">Илгээсэн, илгээхээр дараалалд орсон и-мэйл алга.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {emails.map((e) => (
                  <li key={e.id}>
                    <span className="flex justify-between gap-2">
                      <span className="font-medium">{EMAIL_KIND_LABEL[e.kind]}</span>
                      <span className={e.status === "failed" ? "text-destructive" : "text-muted-foreground"}>{EMAIL_STATUS_LABEL[e.status]}</span>
                    </span>
                    <span className="text-muted-foreground block text-xs break-all">
                      {e.toEmail ?? "хүлээн авагч тодорхойгүй"} · {formatDateTime(e.sentAt ?? e.createdAt)}
                    </span>
                    {e.error && <span className={e.status === "failed" ? "text-destructive block text-xs" : "text-muted-foreground block text-xs"}>{e.error}</span>}
                    {(e.status === "failed" || e.status === "skipped") && (
                      <span className="mt-2 block">
                        <EmailButton retryId={e.id} label="Дахин оролдох" />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {wasPaid && (
              <div className="mt-3">
                <EmailButton orderId={order.id} label="Баталгаажуулах и-мэйл дахин илгээх" />
              </div>
            )}
          </Card>

          <Card title="eBarimt" id="ebarimt-title">
            <p className="text-sm">
              {recipient ? (recipient.type === "organization" ? `Байгууллага · РД ${recipient.customerRegNo}` : `Иргэн${recipient.consumerNo ? ` · ${recipient.consumerNo}` : " · дугаар өгөөгүй"}`) : "Хүлээн авагчийн мэдээлэл алга"}
            </p>
            {!env.EBARIMT_ENABLED && <p className="text-muted-foreground mt-2 text-xs">eBarimt унтраалттай (EBARIMT_ENABLED). Баримтыг гараар олгоно, мэдээллийг CSV-ээс авна.</p>}
            {receipts.length > 0 && (
              <ul className="mt-3 space-y-2 text-sm">
                {receipts.map((r) => (
                  <li key={r.id}>
                    <span className="flex justify-between gap-2">
                      <span className="font-medium">{RECEIPT_LABEL[r.status]}</span>
                      <span className="tabular-nums">{formatMnt(r.amountMnt)}</span>
                    </span>
                    <span className="text-muted-foreground block text-xs break-all">
                      {r.ddtd ?? "ДДТД байхгүй"} · {formatDateTime(r.issuedAt ?? r.createdAt)}
                    </span>
                    {r.error && <span className="text-destructive block text-xs">{r.error}</span>}
                  </li>
                ))}
              </ul>
            )}
            {env.EBARIMT_ENABLED && (!lastReceipt || lastReceipt.status !== "issued" || left !== lastReceipt.amountMnt) && !order.isTest && (
              <div className="mt-3">
                <ReceiptButton orderId={order.id} label={lastReceipt ? "Дахин оролдох" : "Баримт гаргах"} />
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
