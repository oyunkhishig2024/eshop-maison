"use client";

import { HeartIcon } from "lucide-react";
import Link from "next/link";
import { ProductCard } from "@/components/shop/product-card";
import { useStore } from "@/components/shop/store";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Product } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export function WishlistGrid() {
  const { wishlist, addToCart, catalog, ready } = useStore();
  const items = wishlist.map(catalog.getProduct).filter((p): p is Product => !!p);
  if (!ready) return <Skeleton className="h-96 rounded-2xl" />;

  if (!items.length)
    return (
      <div className="bg-card mx-auto flex max-w-md flex-col items-center rounded-2xl border border-dashed px-6 py-16 text-center">
        <span className="bg-secondary grid size-14 place-items-center rounded-full">
          <HeartIcon className="text-caramel size-6" />
        </span>
        <h2 className="font-heading mt-5 text-2xl font-medium">Хадгалсан бараа алга</h2>
        <p className="text-muted-foreground mt-2 text-sm">Таалагдсан барааны зүрхэн дээр дарвал энд хадгалагдана.</p>
        <Link href="/products" className={cn(buttonVariants(), "mt-6 h-12 rounded-full px-7")}>
          Дэлгүүр үзэх
        </Link>
      </div>
    );

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
      {items.map((p, i) => (
        <div key={p.slug} className="flex flex-col gap-3">
          <ProductCard product={p} eager={i < 4} />
          {/* Размер, өнгө сонгох шаардлагатай бол өөрөө таамаглахгүй, барааны хуудас руу */}
          {p.stock > 0 && (p.sizes || (p.colors?.length ?? 0) > 1) ? (
            <Link href={`/products/${p.slug}`} className={cn(buttonVariants({ variant: "outline" }), "mt-auto rounded-full")}>
              Сонголт хийх
            </Link>
          ) : (
            <Button variant="outline" className="mt-auto rounded-full" disabled={p.stock === 0} onClick={() => addToCart({ slug: p.slug, color: p.colors?.[0]?.name, qty: 1 })}>
              {p.stock === 0 ? "Дууссан" : "Сагсанд хийх"}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
