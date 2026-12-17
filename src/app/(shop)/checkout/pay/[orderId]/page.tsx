import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PayPanel } from "@/components/checkout/pay-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { orderNumber } from "@/lib/orders";
import { isMockPayments } from "@/lib/verifymn";
import { getMyOrder } from "@/server/orders";
import { latestPayment } from "@/server/payments";

export const metadata: Metadata = { title: "Төлбөр төлөх" };

export default function PayPage({ params }: PageProps<"/checkout/pay/[orderId]">) {
  return (
    <div className="px-4 pt-8 pb-16 sm:px-6 md:pt-12">
      <h1 className="font-heading mb-6 text-center text-3xl tracking-tight">QPay төлбөр</h1>
      <Suspense fallback={<Skeleton className="mx-auto h-[34rem] max-w-md rounded-2xl" />}>
        <Pay params={params} />
      </Suspense>
    </div>
  );
}

async function Pay({ params }: Pick<PageProps<"/checkout/pay/[orderId]">, "params">) {
  const order = await getMyOrder((await params).orderId);
  if (!order) notFound();
  if (order.status !== "pending" && order.status !== "cancelled") redirect(`/checkout/success?order=${order.id}`);
  const payment = await latestPayment(order.id);
  return (
    <PayPanel
      key={order.id}
      orderId={order.id}
      number={orderNumber(order.id)}
      totalMnt={order.totalMnt}
      order={order.status}
      payment={payment?.status ?? null}
      qrImage={payment?.qrImage ?? null}
      urls={payment?.urls ?? []}
      holdExpiresAt={order.holdExpiresAt?.toISOString() ?? null}
      mock={isMockPayments}
    />
  );
}
