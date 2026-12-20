"use client";

import { ShoppingBagIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useStore } from "@/components/shop/store";
import { Button, buttonVariants } from "@/components/ui/button";
import type { OrderCardData } from "@/lib/stylist";
import { cn, formatMnt } from "@/lib/utils";

/** Чат доторх барааны карт. Сонголтгүй (нэг хувилбартай) бол шууд сагсанд нэмнэ, үгүй бол барааны хуудас руу. */
export function ChatProductCard({ slug, onNavigate }: { slug: string; onNavigate: () => void }) {
  const { catalog, addToCart, ready } = useStore();
  const product = catalog.getProduct(slug);
  if (!product) return null;
  const inStock = product.variants.filter((v) => v.stock > 0);
  const single = product.variants.length === 1 ? product.variants[0] : undefined;
  const href = `/products/${product.slug}`;
  return (
    <div className="bg-card flex gap-3 rounded-xl border p-2.5">
      <Link href={href} onClick={onNavigate} className="bg-muted relative h-24 w-19 shrink-0 overflow-hidden rounded-lg">
        <Image src={product.image} alt={product.name} fill sizes="80px" className="object-cover" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={href} onClick={onNavigate} className="line-clamp-2 text-sm font-medium hover:underline">
          {product.name}
        </Link>
        <p className="mt-0.5 flex items-baseline gap-1.5 text-sm">
          <span className="font-semibold">{formatMnt(product.priceMnt)}</span>
          {product.compareAtMnt && <s className="text-muted-foreground text-xs">{formatMnt(product.compareAtMnt)}</s>}
        </p>
        <div className="mt-auto pt-2">
          {inStock.length === 0 ? (
            <span className="text-caramel text-xs">Дууссан</span>
          ) : single ? (
            <Button
              size="sm"
              disabled={!ready}
              onClick={() => addToCart({ slug: product.slug, color: single.color, size: single.size, qty: 1 })}
              className="rounded-full"
            >
              <ShoppingBagIcon data-icon="inline-start" /> Сагсанд нэмэх
            </Button>
          ) : (
            <Link href={href} onClick={onNavigate} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full")}>
              Сонголт харах
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export function ChatOrderCard({ order, onNavigate }: { order: OrderCardData; onNavigate: () => void }) {
  return (
    <Link href={`/account/orders/${order.id}`} onClick={onNavigate} className="bg-card hover:bg-muted/50 block rounded-xl border p-3.5 text-sm transition-colors">
      <p className="flex items-center justify-between gap-3">
        <span className="font-medium">{order.number}</span>
        <span className="text-muted-foreground text-xs">{order.date}</span>
      </p>
      <p className="text-caramel mt-1 text-xs font-medium">{order.status}</p>
      <ul className="text-muted-foreground mt-2 space-y-0.5 text-xs">
        {order.items.slice(0, 3).map((item, i) => (
          <li key={i} className="truncate">
            {item.name} × {item.qty}
          </li>
        ))}
        {order.items.length > 3 && <li>+ {order.items.length - 3} бараа</li>}
      </ul>
      <p className="mt-2 font-semibold">{formatMnt(order.totalMnt)}</p>
    </Link>
  );
}
