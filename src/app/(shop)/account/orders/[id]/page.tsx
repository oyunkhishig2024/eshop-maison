import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUS_LABEL, orderNumber } from "@/lib/orders";
import { formatMnt } from "@/lib/utils";
import { getMyOrder } from "@/server/orders";

export const metadata: Metadata = { title: "Захиалга" };

export default function OrderPage({ params }: PageProps<"/account/orders/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12">
      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <OrderDetail params={params} />
      </Suspense>
    </main>
  );
}

async function OrderDetail({ params }: Pick<PageProps<"/account/orders/[id]">, "params">) {
  const order = await getMyOrder((await params).id);
  if (!order) notFound();
  return (
    <>
      <h1 className="font-heading text-4xl font-medium tracking-tight">{orderNumber(order.id)}</h1>
      <p className="text-muted-foreground mt-2">{ORDER_STATUS_LABEL[order.status]}</p>
      <ul className="mt-6 divide-y">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-4 py-3">
            <span>
              {i.name} × {i.qty}
              {i.options && <span className="text-muted-foreground"> · {i.options}</span>}
            </span>
            <span>{formatMnt(i.unitPriceMnt * i.qty)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-right font-medium">Нийт {formatMnt(order.totalMnt)}</p>
    </>
  );
}
