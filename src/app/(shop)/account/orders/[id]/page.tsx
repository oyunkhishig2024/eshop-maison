import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddressLines, OrderItems, OrderTotals } from "@/components/account/order";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUS_LABEL, orderNumber } from "@/lib/orders";
import { cn, formatDate } from "@/lib/utils";
import { getMyOrder } from "@/server/orders";
import { latestPayment } from "@/server/payments";

export const metadata: Metadata = { title: "Захиалга" };

export default function OrderPage({ params }: PageProps<"/account/orders/[id]">) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12">
      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <OrderDetail params={params} />
      </Suspense>
    </div>
  );
}

async function OrderDetail({ params }: Pick<PageProps<"/account/orders/[id]">, "params">) {
  const order = await getMyOrder((await params).id);
  if (!order) notFound();
  const payment = await latestPayment(order.id);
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
      {order.shippingAddress.name && (
        <div className="bg-card mt-4 rounded-2xl border p-5">
          <h2 className="font-heading mb-3 text-xl">Хүргэх хаяг</h2>
          <AddressLines address={order.shippingAddress} />
        </div>
      )}
    </>
  );
}
