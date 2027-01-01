"use client";

import { MinusIcon, PlusIcon, ShoppingBagIcon, TruckIcon, XIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { MAX_QTY, standardShippingMnt, type CartDetailLine } from "@/lib/cart";
import { EXPRESS_SHIPPING_MNT, FREE_SHIPPING_MNT } from "@/lib/constants";
import { VAT_NOTE } from "@/lib/vat";
import { cn, formatMnt } from "@/lib/utils";
import { useCartDetails, useStore } from "./store";

export function FreeShippingMeter({ subtotalMnt }: { subtotalMnt: number }) {
  const left = FREE_SHIPPING_MNT - subtotalMnt;
  return (
    <div className="space-y-2 text-sm">
      <p className="flex items-center gap-2">
        <TruckIcon className="text-caramel size-4 shrink-0" />
        {left > 0 ? (
          <span>
            Үнэгүй хүргэлтэд <strong className="font-semibold">{formatMnt(left)}</strong> дутуу
          </span>
        ) : (
          <span>Стандарт хүргэлт үнэгүй боллоо</span>
        )}
      </p>
      <div className="bg-secondary h-1.5 overflow-hidden rounded-full">
        <div className="bg-caramel h-full rounded-full transition-all" style={{ width: `${Math.min(100, (subtotalMnt / FREE_SHIPPING_MNT) * 100)}%` }} />
      </div>
    </div>
  );
}

export function CartLineItem({ line, onNavigate, large }: { line: CartDetailLine; onNavigate?: () => void; large?: boolean }) {
  const { setQty, removeLine } = useStore();
  const { product, variant } = line;
  const image = product.colors?.find((c) => c.name === line.color)?.image ?? product.image;
  const options = [line.color, line.size && `Размер ${line.size}`].filter(Boolean).join(" · ");
  const href = `/products/${product.slug}`;

  return (
    <li className="flex gap-4 py-5">
      <Link href={href} onClick={onNavigate} className={cn("bg-muted relative shrink-0 overflow-hidden rounded-lg", large ? "h-32 w-26 sm:h-36 sm:w-29" : "h-24 w-19")}>
        <Image src={image} alt={product.name} fill sizes="120px" loading="eager" className="object-cover" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={href} onClick={onNavigate} className={cn("font-medium hover:underline", large && "font-heading text-lg")}>
              {product.name}
            </Link>
            {options && <p className="text-muted-foreground mt-0.5 text-xs">{options}</p>}
            {large && <p className="text-muted-foreground mt-1 text-sm">Нэгж үнэ {formatMnt(line.unitPriceMnt)}</p>}
            {line.qty > variant.stock && (
              <p className="text-destructive mt-1 text-xs">{variant.stock === 0 ? "Дууссан байна, сагснаас хасна уу" : `Нөөцөд ${variant.stock} ширхэг л байна`}</p>
            )}
          </div>
          <Button variant="ghost" size="icon-sm" aria-label={`${product.name} хасах`} onClick={() => removeLine(line.key)} className="text-muted-foreground -mt-1 -mr-1">
            <XIcon />
          </Button>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
          <div className="flex h-8 items-center rounded-full border">
            <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="Тоо хасах" disabled={line.qty <= 1} onClick={() => setQty(line.key, line.qty - 1)}>
              <MinusIcon />
            </Button>
            <span className="w-7 text-center text-sm tabular-nums" aria-live="polite" data-testid="qty">
              {line.qty}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-full"
              aria-label="Тоо нэмэх"
              disabled={line.qty >= Math.min(variant.stock, MAX_QTY)}
              onClick={() => setQty(line.key, line.qty + 1)}
            >
              <PlusIcon />
            </Button>
          </div>
          <p className="ml-auto font-medium tabular-nums">{formatMnt(line.lineTotalMnt)}</p>
        </div>
      </div>
    </li>
  );
}

export function EmptyBag({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="bg-secondary grid size-16 place-items-center rounded-full">
        <ShoppingBagIcon className="size-6" />
      </span>
      <p className="font-heading mt-5 text-2xl">Таны сагс хоосон байна</p>
      <p className="text-muted-foreground mt-2 max-w-xs text-sm">Таалагдсан эдлэлээ сагсанд нэмээрэй.</p>
      <Link href="/products" onClick={onNavigate} className={cn(buttonVariants({ size: "lg" }), "mt-6 h-11 rounded-full px-6")}>
        Дэлгүүр үзэх
      </Link>
    </div>
  );
}

/** Хажуугаас гарч ирэх сагс: header-ээс эсвэл бараа нэмсний дараа нээгдэнэ. */
export function CartSheet() {
  const { cartOpen, setCartOpen } = useStore();
  const { lines, subtotalMnt, count } = useCartDetails();
  const close = () => setCartOpen(false);

  return (
    <Sheet open={cartOpen} onOpenChange={setCartOpen}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="font-heading text-2xl font-normal">Сагс {count > 0 && <span className="text-muted-foreground">({count})</span>}</SheetTitle>
          <SheetDescription className="sr-only">Сагсан дахь бараа</SheetDescription>
        </SheetHeader>

        {lines.length === 0 ? (
          <EmptyBag onNavigate={close} />
        ) : (
          <>
            <div className="border-b px-6 py-4">
              <FreeShippingMeter subtotalMnt={subtotalMnt} />
            </div>
            <ul className="flex-1 divide-y overflow-y-auto px-6">
              {lines.map((line) => (
                <CartLineItem key={line.key} line={line} onNavigate={close} />
              ))}
            </ul>
            <SheetFooter className="bg-muted/40 gap-3 border-t px-6 py-5">
              <div className="flex items-baseline justify-between">
                <span>Барааны дүн</span>
                <span className="text-lg font-semibold tabular-nums">{formatMnt(subtotalMnt)}</span>
              </div>
              <p className="text-muted-foreground text-xs">{[VAT_NOTE, "Хүргэлтийн төлбөр тусдаа тооцогдоно."].filter(Boolean).join(" ")}</p>
              <Link href="/checkout" onClick={close} className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full")}>
                Захиалах
              </Link>
              <Link href="/cart" onClick={close} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full")}>
                Сагс харах
              </Link>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** /cart дээрх бүтэн сагс. */
export function CartView() {
  const { lines, subtotalMnt, count } = useCartDetails();
  const { ready } = useStore();
  if (!ready) return <Skeleton className="h-80 rounded-2xl" />;
  if (lines.length === 0) return <EmptyBag />;

  const shippingMnt = standardShippingMnt(subtotalMnt);
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_24rem] lg:gap-16">
      <div>
        <div className="bg-card rounded-xl border p-5">
          <FreeShippingMeter subtotalMnt={subtotalMnt} />
        </div>
        <ul className="divide-y border-b">
          {lines.map((line) => (
            <CartLineItem key={line.key} line={line} large />
          ))}
        </ul>
        <Link href="/products" className="mt-6 inline-block text-sm underline underline-offset-4">
          Үргэлжлүүлэн үзэх
        </Link>
      </div>

      <aside aria-label="Захиалгын дүн" className="bg-card h-fit space-y-5 rounded-2xl border p-6 lg:sticky lg:top-28">
        <h2 className="font-heading text-2xl">Захиалгын дүн</h2>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Бараа ({count} ширхэг)</dt>
            <dd className="tabular-nums">{formatMnt(subtotalMnt)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Стандарт хүргэлт</dt>
            <dd className="tabular-nums">{shippingMnt ? formatMnt(shippingMnt) : "Үнэгүй"}</dd>
          </div>
          <div className="flex justify-between border-t pt-4 text-base font-semibold">
            <dt>Нийт</dt>
            <dd className="tabular-nums" data-testid="cart-total">
              {formatMnt(subtotalMnt + shippingMnt)}
            </dd>
          </div>
        </dl>
        <p className="text-muted-foreground text-xs">
          {VAT_NOTE} Шуурхай хүргэлт ({formatMnt(EXPRESS_SHIPPING_MNT)}) сонгох бол төлбөр хийх үедээ сонгоно.
        </p>
        <Link href="/checkout" className={cn(buttonVariants({ size: "lg" }), "h-12 w-full rounded-full text-base")}>
          Захиалах
        </Link>
      </aside>
    </div>
  );
}
