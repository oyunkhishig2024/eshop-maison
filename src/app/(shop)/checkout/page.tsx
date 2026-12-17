import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { EmptyBag } from "@/components/shop/cart";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { cartDetails } from "@/lib/cart";
import { getCartLines } from "@/server/cart-data";
import { getCatalog } from "@/server/catalog";

export const metadata: Metadata = { title: "Захиалга баталгаажуулах" };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pt-10 pb-16 sm:px-6 md:pt-14">
      <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Захиалах</h1>
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-2xl" />}>
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  const user = await requireUser("/checkout");
  const [cart, catalog] = await Promise.all([getCartLines(), getCatalog()]);
  const { lines, subtotalMnt } = cartDetails(cart, catalog.products);
  if (!lines.length) return <EmptyBag />;
  const summary = lines.map((l) => ({
    key: l.key,
    name: l.product.name,
    options: [l.color, l.size].filter(Boolean).join(" · "),
    qty: l.qty,
    totalMnt: l.lineTotalMnt,
    image: l.product.colors?.find((c) => c.name === l.color)?.image ?? l.product.image,
  }));
  return <CheckoutForm lines={summary} subtotalMnt={subtotalMnt} defaultName={user.name} />;
}
