import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUS_LABEL, orderNumber } from "@/lib/orders";
import { formatDate, formatMnt } from "@/lib/utils";
import { getMyOrders } from "@/server/orders";

export const metadata: Metadata = { title: "Миний захиалга" };

export default function OrdersPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12">
      <h1 className="font-heading text-4xl font-medium tracking-tight">Миний захиалга</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-40 w-full" />}>
        <Orders />
      </Suspense>
    </div>
  );
}

async function Orders() {
  const orders = await getMyOrders();
  if (!orders.length) return <p className="text-muted-foreground mt-6">Захиалга алга байна.</p>;
  return (
    <ul className="mt-6 divide-y">
      {orders.map((o) => (
        <li key={o.id}>
          <Link href={`/account/orders/${o.id}`} className="flex flex-wrap justify-between gap-2 py-4">
            <span className="font-medium">{orderNumber(o.id)}</span>
            <span className="text-muted-foreground">
              {formatDate(o.createdAt)} · {ORDER_STATUS_LABEL[o.status]} · {formatMnt(o.totalMnt)}
            </span>
          </Link>
          {o.status === "pending" && (
            <Link href={`/checkout/pay/${o.id}`} className="mb-4 inline-block text-sm font-medium underline underline-offset-4">
              Төлбөр үргэлжлүүлэх
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
