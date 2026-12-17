"use client";

import { CheckIcon, SparklesIcon, StarIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { MAX_COMPARE } from "@/lib/cart";
import { LOW_STOCK, type Product } from "@/lib/catalog";
import { cn, formatMnt } from "@/lib/utils";
import { ProductCard } from "./product-card";
import { useCatalog, useStore } from "./store";

function useCompared() {
  const { compare, catalog } = useStore();
  return compare.map(catalog.getProduct).filter((p): p is Product => !!p);
}

/** Харьцуулах бараа сонгосон үед доор гарах самбар. */
export function CompareTray() {
  const { toggleCompare, clearCompare } = useStore();
  const items = useCompared();
  const pathname = usePathname();
  if (!items.length || pathname === "/compare") return null;

  return (
    <div role="region" aria-label="Харьцуулах бараа" className="bg-background/95 shadow-foreground/10 fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border p-2.5 pl-3 shadow-xl backdrop-blur sm:bottom-6">
      <ul className="flex gap-2">
        {Array.from({ length: MAX_COMPARE }, (_, i) => items[i]).map((p, i) =>
          p ? (
            <li key={p.slug} className="group bg-muted relative size-11 overflow-hidden rounded-lg">
              <Image src={p.image} alt={p.name} fill sizes="44px" className="object-cover" />
              <button
                type="button"
                onClick={() => toggleCompare(p.slug)}
                aria-label={`${p.name} харьцуулалтаас хасах`}
                className="bg-foreground/50 text-background absolute inset-0 grid place-items-center opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              >
                <XIcon className="size-4" />
              </button>
            </li>
          ) : (
            <li key={i} className="hidden size-11 rounded-lg border border-dashed sm:block" />
          ),
        )}
      </ul>
      <p className="text-muted-foreground hidden text-xs sm:block">
        {items.length}/{MAX_COMPARE}
      </p>
      <Button variant="ghost" size="sm" className="ml-auto" onClick={clearCompare}>
        Арилгах
      </Button>
      <Link
        href="/compare"
        aria-disabled={items.length < 2}
        className={cn(buttonVariants({ size: "lg" }), "h-10 rounded-full px-5", items.length < 2 && "pointer-events-none opacity-50")}
      >
        Харьцуулах{items.length > 1 && ` (${items.length})`}
      </Link>
    </div>
  );
}

// Жинхэнэ AI биш: өгөгдлөөс гаргасан түр дүгнэлт тул зөвхөн showSummary (хөгжүүлэлт)-д харагдана.
function verdict(items: Product[]) {
  const cheapest = items.reduce((a, b) => (b.priceMnt < a.priceMnt ? b : a));
  const loved = items.reduce((a, b) => (b.rating > a.rating || (b.rating === a.rating && b.reviewCount > a.reviewCount) ? b : a));
  return [
    { label: "Үнийн хувьд", product: cheapest, why: `Хамгийн хямд нь: ${formatMnt(cheapest.priceMnt)}.` },
    { label: "Үнэлгээгээр", product: loved, why: `${loved.reviewCount} сэтгэгдэл, дундаж ${loved.rating}★.` },
  ];
}

export function CompareView({ showSummary }: { showSummary: boolean }) {
  const { toggleCompare, clearCompare, addToCart, ready } = useStore();
  const items = useCompared();
  const { products } = useCatalog();

  if (items.length === 0) {
    return (
      <div className="space-y-12">
        <div className="rounded-2xl border border-dashed px-6 py-14 text-center">
          <p className="font-heading text-2xl">Харьцуулах бараа алга</p>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">Барааны «Харьцуулах» товчийг дарж {MAX_COMPARE} хүртэл барааг зэрэгцүүлнэ.</p>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {products.slice(0, 8).map((p, i) => (
            <ProductCard key={p.slug} product={p} eager={i < 4} />
          ))}
        </div>
      </div>
    );
  }

  const specLabels = [...new Set(items.flatMap((p) => p.specs.map(([label]) => label)))];
  const rows: [string, (p: Product) => React.ReactNode][] = [
    [
      "Үнэ",
      (p) => (
        <span className="font-semibold">
          {formatMnt(p.priceMnt)} {p.compareAtMnt && <s className="text-muted-foreground font-normal">{formatMnt(p.compareAtMnt)}</s>}
        </span>
      ),
    ],
    [
      "Үнэлгээ",
      (p) => (
        <span className="flex items-center gap-1">
          <StarIcon className="fill-caramel text-caramel size-3.5" /> {p.rating} <span className="text-muted-foreground">({p.reviewCount})</span>
        </span>
      ),
    ],
    ["Ангилал", (p) => p.categoryName],
    ["Нөөц", (p) => (p.stock === 0 ? "Дууссан" : p.stock <= LOW_STOCK ? <span className="text-caramel">Сүүлийн {p.stock}</span> : "Бэлэн байгаа")],
    ["Өнгө", (p) => p.colors?.map((c) => c.name).join(", ") ?? "—"],
    ["Размер", (p) => p.sizes?.join(" · ") ?? "Нэг хэмжээ"],
    ...specLabels.map((label): [string, (p: Product) => React.ReactNode] => [label, (p) => p.specs.find(([l]) => l === label)?.[1] ?? "—"]),
    [
      "Онцлог",
      (p) => (
        <ul className="space-y-1.5">
          {p.highlights.map((h) => (
            <li key={h} className="flex gap-2">
              <CheckIcon className="text-caramel mt-0.5 size-3.5 shrink-0" /> {h}
            </li>
          ))}
        </ul>
      ),
    ],
  ];

  return (
    <div className="space-y-10">
      {showSummary && items.length > 1 && (
        <section className="bg-secondary rounded-2xl p-6 sm:p-8">
          <p className="flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
            <SparklesIcon className="text-caramel size-4" /> Дүгнэлт
          </p>
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            {verdict(items).map((v) => (
              <div key={v.label}>
                <p className="text-muted-foreground text-xs">{v.label}</p>
                <p className="font-heading mt-1 text-xl">{v.product.name}</p>
                <p className="text-muted-foreground mt-1 text-sm">{v.why}</p>
              </div>
            ))}
          </div>
          <p className="text-muted-foreground mt-6 text-xs">Жишээ хэсэг (зөвхөн хөгжүүлэлтэд харагдана)</p>
        </section>
      )}

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[40rem] table-fixed border-collapse text-sm">
          <thead>
            <tr>
              <td className="w-32 sm:w-40">
                <Button variant="ghost" size="sm" onClick={clearCompare} className="text-muted-foreground">
                  Бүгдийг арилгах
                </Button>
              </td>
              {items.map((p) => (
                <th key={p.slug} className="p-2 text-left align-top font-normal">
                  <div className="bg-muted relative aspect-4/5 overflow-hidden rounded-xl">
                    <Image src={p.image} alt={p.name} fill sizes="250px" className="object-cover" />
                    <Button variant="secondary" size="icon-sm" className="bg-background/90 absolute top-2 right-2 rounded-full" aria-label={`${p.name} хасах`} onClick={() => toggleCompare(p.slug)}>
                      <XIcon />
                    </Button>
                  </div>
                  <Link href={`/products/${p.slug}`} className="font-heading mt-3 block text-lg leading-snug hover:underline">
                    {p.name}
                  </Link>
                  {p.sizes || (p.colors?.length ?? 0) > 1 ? (
                    <Link href={`/products/${p.slug}`} className={cn(buttonVariants({ variant: "outline" }), "mt-3 h-9 w-full rounded-full")}>
                      Сонголт хийх
                    </Link>
                  ) : (
                    <Button className="mt-3 h-9 w-full rounded-full" disabled={!ready || p.stock === 0} onClick={() => addToCart({ slug: p.slug, color: p.colors?.[0]?.name, qty: 1 })}>
                      {p.stock === 0 ? "Дууссан" : "Сагсанд хийх"}
                    </Button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label} className="border-t">
                <th scope="row" className="text-muted-foreground py-4 pr-4 text-left align-top text-xs font-medium tracking-wider uppercase">
                  {label}
                </th>
                {items.map((p) => (
                  <td key={p.slug} className="p-2 py-4 align-top">
                    {cell(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {items.length < MAX_COMPARE && (
        <p className="text-muted-foreground text-sm">
          Өөр {MAX_COMPARE - items.length} бараа{" "}
          <Link href="/products" className="text-foreground underline underline-offset-4">
            дэлгүүрээс
          </Link>{" "}
          нэмж болно.
        </p>
      )}
    </div>
  );
}
