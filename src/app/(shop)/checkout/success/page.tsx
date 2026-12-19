import { CheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AddressLines, OrderItems, OrderTotals } from "@/components/account/order";
import { ReceiptCard } from "@/components/checkout/receipt-card";
import { HydrateStore } from "@/components/shop/store";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { env } from "@/lib/env";
import { orderNumber } from "@/lib/orders";
import { cn } from "@/lib/utils";
import { verifyClient } from "@/lib/verifymn";
import { getCartLines, getWishlistSlugs } from "@/server/cart-data";
import { getMyOrder } from "@/server/orders";
import { latestPayment, tryCheckPayment } from "@/server/payments";

export const metadata: Metadata = { title: "Захиалга баталгаажлаа" };

export default function SuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-12 h-96 max-w-3xl rounded-2xl" />}>
      <Confirmation searchParams={searchParams} />
    </Suspense>
  );
}

// URL-ийн параметрт итгэхгүй: эзэмшил болон төлөвийг DB, шаардлагатай бол Verify-ээс шалгана.
async function Confirmation({ searchParams }: Pick<PageProps<"/checkout/success">, "searchParams">) {
  const { order: raw } = await searchParams;
  const id = typeof raw === "string" ? raw : "";
  let order = await getMyOrder(id);
  if (!order) notFound();
  if (order.status === "pending") {
    const payment = await latestPayment(order.id);
    if (payment?.status === "open") await tryCheckPayment(payment.id, "poll", verifyClient());
    order = (await getMyOrder(id))!;
  }
  if (order.status === "pending") redirect(`/checkout/pay/${order.id}`);
  if (order.status === "cancelled") redirect(`/account/orders/${order.id}`);
  const [cart, wishlist] = await Promise.all([getCartLines(), getWishlistSlugs()]);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 pb-16 sm:px-6 md:pt-16">
      {/* Төлөгдсөн бараа сагснаас хасагдсан: header-ийн сагсыг шинэчилнэ. */}
      <HydrateStore cart={cart} wishlist={wishlist} />
      <div className="flex flex-col items-center text-center">
        <span className="bg-foreground text-background grid size-14 place-items-center rounded-full">
          <CheckIcon className="size-6" />
        </span>
        <h1 className="font-heading mt-5 text-4xl tracking-tight">Төлбөр баталгаажлаа</h1>
        <p className="text-muted-foreground mt-3">
          Захиалгын дугаар <span className="text-foreground font-medium">{orderNumber(order.id)}</span>. Баярлалаа!
        </p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-[3fr_2fr] md:items-start">
        <section className="bg-card space-y-5 rounded-2xl border p-5">
          <OrderItems items={order.items} />
          <div className="border-t pt-4">
            <OrderTotals order={order} />
          </div>
        </section>
        <section className="bg-card rounded-2xl border p-5">
          <h2 className="font-heading mb-3 text-xl">Хүргэх хаяг</h2>
          <AddressLines address={order.shippingAddress} />
        </section>
      </div>

      {env.EBARIMT_ENABLED && !order.isTest && <ReceiptCard orderId={order.id} />}

      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href={`/account/orders/${order.id}`} className={cn(buttonVariants(), "h-12 rounded-full px-7")}>
          Захиалга харах
        </Link>
        <Link href="/products" className={cn(buttonVariants({ variant: "outline" }), "h-12 rounded-full px-7")}>
          Үргэлжлүүлэн үзэх
        </Link>
      </div>
    </div>
  );
}
