import { StarIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { LOW_STOCK, type Product } from "@/lib/catalog";
import { cn, formatMnt } from "@/lib/utils";
import { CompareToggle, WishlistButton } from "./product-actions";

/** `eager`: эхний эгнээний карт (ихэвчлэн LCP). */
export function ProductCard({ product, sizes = "(min-width: 1024px) 25vw, 50vw", eager }: { product: Product; sizes?: string; eager?: boolean }) {
  const badge = product.compareAtMnt ? "Хямдрал" : product.isNew ? "Шинэ" : null;
  return (
    <article className="group relative">
      <div className="bg-muted relative aspect-4/5 overflow-hidden rounded-xl">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes={sizes}
          loading={eager ? "eager" : undefined}
          className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
        />
        {badge && <span className="bg-background/90 absolute top-3 left-3 rounded-full px-2.5 py-1 text-[0.65rem] font-medium tracking-wider uppercase">{badge}</span>}
        <WishlistButton slug={product.slug} name={product.name} className="absolute top-3 right-3" />
        {/* Хулганатай төхөөрөмж дээр hover-оор гарна, мэдрэгчтэйд үргэлж харагдана */}
        <CompareToggle
          slug={product.slug}
          name={product.name}
          className="absolute bottom-3 left-3 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:aria-pressed:opacity-100"
        />
      </div>

      <div className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted-foreground text-[0.7rem] tracking-wider uppercase">{product.categoryName}</p>
          <h3 className="mt-1 line-clamp-2 text-sm font-medium sm:text-base">
            {/* Сунгасан холбоос: карт бүхэлдээ дарагдана. */}
            <Link href={`/products/${product.slug}`} className="after:absolute after:inset-0">
              {product.name}
            </Link>
          </h3>
        </div>
        {product.reviewCount > 0 && (
          <p className="text-muted-foreground mt-0.5 flex shrink-0 items-center gap-1 text-xs">
            <StarIcon className="fill-caramel text-caramel size-3.5" aria-hidden />
            <span className="sr-only">Үнэлгээ</span>
            {product.rating}
          </p>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="flex items-baseline gap-2">
          <span className="font-semibold">{formatMnt(product.priceMnt)}</span>
          {product.compareAtMnt && <s className="text-muted-foreground">{formatMnt(product.compareAtMnt)}</s>}
        </p>
        {product.stock <= LOW_STOCK ? (
          <span className="text-caramel text-xs">{product.stock === 0 ? "Дууссан" : `Сүүлийн ${product.stock}`}</span>
        ) : (
          product.colors &&
          product.colors.length > 1 && (
            <span className="flex gap-1" role="img" aria-label={`${product.colors.length} өнгө`}>
              {product.colors.map((c) => (
                <span key={c.name} className="ring-border size-3 rounded-full ring-1" style={{ background: c.hex }} />
              ))}
            </span>
          )
        )}
      </div>
    </article>
  );
}

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("flex gap-0.5", className)} role="img" aria-label={`5 одноос ${rating}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} className={cn("text-caramel size-3.5", i <= Math.round(rating) ? "fill-caramel" : "fill-transparent opacity-40")} />
      ))}
    </span>
  );
}
