import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddressLines, OrderItems, OrderTotals } from "@/components/account/order";
import { ReviewDialog } from "@/components/account/review-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUS_LABEL, orderNumber } from "@/lib/orders";
import { cn, formatDate } from "@/lib/utils";
import { requireUser } from "@/lib/auth/session";
import { getMyOrder } from "@/server/orders";
import { getOrderReviewState } from "@/server/reviews";
import { latestPayment } from "@/server/payments";

export const metadata: Metadata = { title: "Захиалга" };

export default function OrderPage({ params }: PageProps<"/account/orders/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-48 w-full" />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({ params }: Pick<PageProps<"/account/orders/[id]">, "params">) {
  const order = await getMyOrder((await params).id);
  if (!order) notFound();
  const [payment, reviewState] = await Promise.all([latestPayment(order.id), requireUser().then((u) => getOrderReviewState(u.id, order.id))]);
  const reviewable = order.items.flatMap((i) => (i.productId === null ? [] : [{ ...i, productId: i.productId }]));
  return (
    <>
      <h1 className="font-heading text-4xl font-medium tracking-tight">{orderNumber(order.id)}</h1>
      <p className="text-muted-foreground mt-2">
        {formatDate(order.createdAt)} · {ORDER_STATUS_LABEL[order.status]}
      </p>
      {order.status === "pending" && (
        <Link href={`/checkout/pay/${order.id}`} className={cn(buttonVariants(), "mt-4 h-11 rounded-full px-6")}>
          Төлбөр үргэлжлүүлэх
        </Link>
      )}
      {payment?.status === "paid_needs_refund" && (
        <p className="bg-secondary mt-4 rounded-xl p-4 text-sm">Төлбөр орсон боловч бараа дууссан байна. Бид тантай холбогдож мөнгийг тань буцаана.</p>
      )}
      <div className="bg-card mt-6 space-y-5 rounded-2xl border p-5">
        <OrderItems items={order.items} />
        <div className="border-t pt-4">
          <OrderTotals order={order} />
        </div>
      </div>
      {reviewState.delivered && reviewable.length > 0 && (
        <section aria-labelledby="review-title" className="bg-card mt-4 rounded-2xl border p-5">
          <h2 id="review-title" className="font-heading mb-3 text-xl">
            Сэтгэгдэл
          </h2>
          <ul className="divide-y text-sm">
            {reviewable.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="font-medium">{i.name}</span>
                <ReviewDialog productId={i.productId} productName={i.name} existing={reviewState.mine.get(i.productId)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {order.shippingAddress.name && (
        <div className="bg-card mt-4 rounded-2xl border p-5">
          <h2 className="font-heading mb-3 text-xl">Хүргэх хаяг</h2>
          <AddressLines address={order.shippingAddress} />
        </div>
      )}
    </>
  );
}
