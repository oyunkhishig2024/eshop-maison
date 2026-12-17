// Сагсны цэвэр тооцоо: client, server хоёрт ижил. Мөнгө бүхэл төгрөгөөр, үнэд НӨАТ багтсан.
import type { Product, Variant } from "@/lib/catalog";
import { FREE_SHIPPING_MNT, STANDARD_SHIPPING_MNT } from "@/lib/constants";

export type CartLine = { slug: string; color?: string; size?: string; qty: number };

export const MAX_QTY = 99;
export const MAX_COMPARE = 4;

export const lineKey = (l: Omit<CartLine, "qty">) => [l.slug, l.color ?? "", l.size ?? ""].join("|");

/** Яг тохирох хувилбар. Олдохгүй бол undefined: өөр хувилбарын үнээр орлуулахгүй. */
export const variantOf = (p: Pick<Product, "variants">, l: { color?: string; size?: string }): Variant | undefined =>
  p.variants.find((v) => v.color === l.color && v.size === l.size);

export function cartDetails(cart: CartLine[], products: Product[]) {
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const lines = cart.flatMap((l) => {
    const product = bySlug.get(l.slug);
    const variant = product && variantOf(product, l);
    if (!product || !variant) return [];
    return [{ ...l, key: lineKey(l), product, variant, unitPriceMnt: variant.priceMnt, lineTotalMnt: variant.priceMnt * l.qty }];
  });
  return {
    lines,
    subtotalMnt: lines.reduce((sum, l) => sum + l.lineTotalMnt, 0),
    count: lines.reduce((sum, l) => sum + l.qty, 0),
  };
}

export type CartDetailLine = ReturnType<typeof cartDetails>["lines"][number];

/** Стандарт хүргэлт: босго хүрвэл үнэгүй. Шуурхай хүргэлт үргэлж төлбөртэй (checkout дээр сонгоно). */
export const standardShippingMnt = (subtotalMnt: number) => (subtotalMnt >= FREE_SHIPPING_MNT ? 0 : STANDARD_SHIPPING_MNT);
