"use client";

import { MinusIcon, PlayIcon, PlusIcon, TruckIcon } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { AskStylistButton } from "@/components/stylist/ask-stylist";
import { Button } from "@/components/ui/button";
import { MAX_QTY, variantOf } from "@/lib/cart";
import { LOW_STOCK, type Product } from "@/lib/catalog";
import { EXPRESS_SHIPPING_MNT, FREE_SHIPPING_MNT, STANDARD_SHIPPING_MNT } from "@/lib/constants";
import { cn, formatMnt } from "@/lib/utils";
import { HlsVideo } from "./hls-video";
import { CompareToggle, WishlistButton } from "./product-actions";
import { Stars } from "./product-card";
import { useStore } from "./store";

type Media = { type: "image" | "video"; src: string };

function Gallery({ product, media }: { product: Product; media: Media[] }) {
  const [index, setIndex] = useState(0);
  const current = media[Math.min(index, media.length - 1)];

  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row md:gap-4 lg:sticky lg:top-24 lg:self-start">
      <div className="flex gap-3 overflow-x-auto p-1 md:flex-col" role="tablist" aria-label="Барааны зураг">
        {media.map((m, i) => (
          <button
            key={m.src}
            type="button"
            role="tab"
            aria-selected={m === current}
            aria-label={m.type === "video" ? "Видео үзэх" : `${i + 1}-р зураг`}
            onClick={() => setIndex(i)}
            className="bg-muted ring-offset-background aria-selected:ring-foreground relative h-24 w-19 shrink-0 overflow-hidden rounded-lg ring-offset-2 transition-opacity not-aria-selected:opacity-70 hover:opacity-100 aria-selected:ring-2"
          >
            {m.type === "image" ? (
              <Image src={m.src} alt="" fill sizes="80px" className="object-cover" />
            ) : (
              <>
                <Image src={product.image} alt="" fill sizes="80px" className="object-cover brightness-75" />
                <PlayIcon className="fill-background text-background absolute inset-0 m-auto size-5" />
              </>
            )}
          </button>
        ))}
      </div>
      <div className="bg-muted relative aspect-4/5 flex-1 overflow-hidden rounded-2xl">
        {current.type === "image" ? (
          <Image key={current.src} src={current.src} alt={product.name} fill preload sizes="(min-width: 1024px) 45vw, 100vw" className="animate-in fade-in object-cover duration-500" />
        ) : (
          <HlsVideo key={current.src} src={current.src} autoPlay muted loop playsInline className="size-full object-cover" aria-label={`${product.name} видео`} />
        )}
        {product.isNew && <span className="bg-background/90 absolute top-4 left-4 rounded-full px-3 py-1 text-xs tracking-wider uppercase">Шинэ</span>}
      </div>
    </div>
  );
}

/** Зургийн цомог + худалдан авах хэсэг. Өнгө сонгоход эхний зураг солигдоно. */
export function ProductHero({ product }: { product: Product }) {
  const { addToCart, ready } = useStore();
  const [qty, setQty] = useState(1);
  const [sizeError, setSizeError] = useState(false);
  const [color, setColor] = useState(product.colors?.[0]);
  const [size, setSize] = useState<string>();

  const lead = color?.image ?? product.gallery[0];
  const media: Media[] = [
    { type: "image", src: lead },
    ...product.gallery.slice(1).filter((src) => src !== lead).map((src) => ({ type: "image" as const, src })),
    ...(product.video ? [{ type: "video" as const, src: product.video }] : []),
  ];

  // Үнэ, нөөц нь сонгосон хувилбарынх; размер сонгоогүй бол тухайн өнгөний бүх хувилбар.
  const ofColor = product.variants.filter((v) => v.color === color?.name);
  // Сонголт бүрэн болсон үед л хувилбар тодорхой: размергүй бараанд өнгө хангалттай.
  const selected = product.sizes && !size ? undefined : variantOf(product, { color: color?.name, size });
  const cheapest = ofColor.reduce<(typeof ofColor)[number] | undefined>((a, v) => (!a || v.priceMnt < a.priceMnt ? v : a), undefined);
  const shown = selected ?? cheapest;
  const priceMnt = shown?.priceMnt ?? product.priceMnt;
  const compareAtMnt = shown?.compareAtMnt;
  const stock = selected ? selected.stock : ofColor.reduce((n, v) => n + v.stock, 0);
  const savePct = compareAtMnt ? Math.round((1 - priceMnt / compareAtMnt) * 100) : 0;
  const maxQty = Math.max(1, Math.min(stock, MAX_QTY));
  const amount = Math.min(qty, maxQty);

  const add = () => {
    if (product.sizes && !size) return setSizeError(true);
    addToCart({ slug: product.slug, color: color?.name, size, qty: amount });
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      <Gallery key={color?.name} product={product} media={media} />

      <div>
        <p className="text-muted-foreground text-xs tracking-[0.25em] uppercase">{product.categoryName}</p>
        <h1 className="font-heading mt-3 text-4xl leading-tight tracking-tight sm:text-5xl">{product.name}</h1>
        {product.reviewCount > 0 && (
          <a href="#reviews" className="mt-4 flex w-fit items-center gap-2 text-sm">
            <Stars rating={product.rating} />
            <span className="font-medium">{product.rating}</span>
            <span className="text-muted-foreground underline-offset-4 hover:underline">{product.reviewCount} сэтгэгдэл</span>
          </a>
        )}

        <p className="mt-6 flex flex-wrap items-baseline gap-3">
          <span className="text-2xl font-semibold" data-testid="price">
            {formatMnt(priceMnt)}
          </span>
          {compareAtMnt && (
            <>
              <s className="text-muted-foreground">{formatMnt(compareAtMnt)}</s>
              <span className="bg-caramel/15 text-caramel rounded-full px-2.5 py-0.5 text-xs font-medium">{savePct}% хэмнэнэ</span>
            </>
          )}
        </p>
        <p className="text-muted-foreground mt-5 leading-relaxed">{product.description}</p>

        {product.colors && (
          <fieldset className="mt-8">
            <legend className="text-sm">
              Өнгө: <span className="text-muted-foreground">{color?.name}</span>
            </legend>
            <div className="mt-3 flex gap-3">
              {product.colors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-label={c.name}
                  aria-pressed={c.name === color?.name}
                  onClick={() => setColor(c)}
                  className="ring-border ring-offset-background aria-pressed:ring-foreground size-9 rounded-full ring-1 ring-offset-2 transition-shadow aria-pressed:ring-2"
                  style={{ background: c.hex }}
                />
              ))}
            </div>
          </fieldset>
        )}

        {product.sizes && (
          <fieldset className="mt-7">
            <legend className="text-sm">
              Размер: <span className={cn("text-muted-foreground", sizeError && "text-destructive")}>{size ?? (sizeError ? "Размераа сонгоно уу" : "сонгоно уу")}</span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {product.sizes.map((s) => {
                const soldOut = !ofColor.some((v) => v.size === s && v.stock > 0);
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={soldOut}
                    aria-pressed={s === size}
                    aria-label={soldOut ? `${s}, дууссан` : s}
                    onClick={() => {
                      setSize(s);
                      setSizeError(false);
                    }}
                    className="hover:border-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background disabled:text-muted-foreground disabled:hover:border-border h-11 min-w-14 rounded-full border px-4 text-sm transition-colors disabled:cursor-not-allowed disabled:line-through"
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="mt-8 flex gap-3">
          <div className="flex h-12 items-center rounded-full border">
            <Button variant="ghost" size="icon" className="ml-1 rounded-full" aria-label="Тоо хасах" disabled={amount <= 1} onClick={() => setQty(amount - 1)}>
              <MinusIcon />
            </Button>
            <span className="w-8 text-center tabular-nums" aria-live="polite">
              {amount}
            </span>
            <Button variant="ghost" size="icon" className="mr-1 rounded-full" aria-label="Тоо нэмэх" disabled={amount >= maxQty} onClick={() => setQty(amount + 1)}>
              <PlusIcon />
            </Button>
          </div>
          <Button size="lg" className="h-12 flex-1 rounded-full text-base" onClick={add} disabled={!ready || stock === 0}>
            {stock === 0 ? "Дууссан" : "Сагсанд хийх"}
          </Button>
          <WishlistButton slug={product.slug} name={product.name} className="size-12 border bg-transparent" />
        </div>

        <p className="mt-4 flex items-center gap-2 text-sm" aria-live="polite">
          <span className={cn("size-2 rounded-full", stock <= LOW_STOCK ? "bg-caramel" : "bg-emerald-600")} />
          {stock === 0 ? "Дууссан" : stock <= LOW_STOCK ? `Сүүлийн ${stock} ширхэг үлдлээ` : "Бэлэн байгаа"}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <CompareToggle slug={product.slug} name={product.name} className="h-9 w-fit border px-3.5 text-sm" />
          <AskStylistButton prompt={`«${product.name}»-ийг юутай хослуулбал зохих вэ?`} className="h-9 px-3.5 text-sm">
            Stylist-аас асуух
          </AskStylistButton>
        </div>

        <p className="bg-card mt-8 flex items-center gap-2.5 rounded-xl border p-4 text-sm">
          <TruckIcon className="text-caramel size-4 shrink-0" /> {formatMnt(FREE_SHIPPING_MNT)}-өөс дээш захиалгад стандарт хүргэлт үнэгүй
        </p>

        <Accordion defaultValue={["details"]} className="mt-8">
          <AccordionItem value="details">
            <AccordionTrigger className="text-base">Дэлгэрэнгүй</AccordionTrigger>
            <AccordionContent>
              <ul className="text-muted-foreground list-disc space-y-1.5 pl-5">
                {product.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="specs">
            <AccordionTrigger className="text-base">Үзүүлэлт</AccordionTrigger>
            <AccordionContent>
              <dl className="divide-y">
                {product.specs.map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[8rem_1fr] gap-4 py-2.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="shipping">
            <AccordionTrigger className="text-base">Хүргэлт</AccordionTrigger>
            <AccordionContent className="text-muted-foreground space-y-2">
              <p>
                Одоогоор зөвхөн Улаанбаатар хотод хүргэнэ. Стандарт хүргэлт {formatMnt(STANDARD_SHIPPING_MNT)} ({formatMnt(FREE_SHIPPING_MNT)}-өөс дээш бол үнэгүй), 1–3
                ажлын өдөр.
              </p>
              <p>Шуурхай хүргэлт {formatMnt(EXPRESS_SHIPPING_MNT)}, тэр өдөртөө эсвэл маргааш.</p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </div>
  );
}
