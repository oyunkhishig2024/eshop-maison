"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/session";
import { MAX_QTY, type CartLine } from "@/lib/cart";
import { findCart, linesOf } from "./cart-data";

// "use server" файлын export бүр гаднаас дуудаж болох endpoint: оролтыг шалгаж, эзэмшлийг findCart/getUser-ээр тогтооно.
// Алдааг throw биш үр дүнгээр буцаана: production-д server-ийн алдааны мессеж client-д очдоггүй.

export type CartResult = { ok: true; lines: CartLine[] } | { ok: false; error: string };

const lineSchema = z.object({
  slug: z.string().min(1).max(200),
  color: z.string().max(100).optional(),
  size: z.string().max(20).optional(),
  qty: z.int().min(0).max(MAX_QTY),
});

const GONE = "Энэ сонголт одоо байхгүй байна.";

async function findVariant(line: Omit<CartLine, "qty">) {
  const [v] = await db
    .select({ id: s.productVariants.id, stock: s.productVariants.stock })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(
      and(
        eq(s.products.slug, line.slug),
        eq(s.products.status, "active"),
        line.color ? eq(s.productVariants.color, line.color) : isNull(s.productVariants.color),
        line.size ? eq(s.productVariants.size, line.size) : isNull(s.productVariants.size),
      ),
    );
  return v;
}

/** Нөөцөөс илүү нэмэхгүй. Нөөцийг энд барихгүй: checkout үед transaction дотор барина. */
export async function addToCart(input: CartLine): Promise<CartResult> {
  const parsed = lineSchema.safeParse(input);
  if (!parsed.success || parsed.data.qty < 1) return { ok: false, error: GONE };
  const line = parsed.data;
  const variant = await findVariant(line);
  if (!variant) return { ok: false, error: GONE };
  if (variant.stock < 1) return { ok: false, error: "Энэ сонголт дууссан байна." };

  const cartId = (await findCart(true))!;
  const max = Math.min(variant.stock, MAX_QTY);
  await db
    .insert(s.cartItems)
    .values({ cartId, variantId: variant.id, qty: Math.min(line.qty, max) })
    .onConflictDoUpdate({ target: [s.cartItems.cartId, s.cartItems.variantId], set: { qty: sql`least(${s.cartItems.qty} + excluded.qty, ${max}::int)` } });
  return { ok: true, lines: await linesOf(cartId) };
}

/** qty 0 бол мөрийг хасна. */
export async function setCartQty(input: CartLine): Promise<CartResult> {
  const parsed = lineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: GONE };
  const line = parsed.data;
  const [cartId, variant] = await Promise.all([findCart(false), findVariant(line)]);
  if (!variant) return { ok: false, error: GONE };
  if (!cartId) return { ok: true, lines: [] };

  const where = and(eq(s.cartItems.cartId, cartId), eq(s.cartItems.variantId, variant.id));
  if (line.qty === 0) await db.delete(s.cartItems).where(where);
  // Нөөц 0 болсон мөрийг 1 болгож бууруулж болно; checkout дээр татгалзана.
  else await db.update(s.cartItems).set({ qty: Math.min(line.qty, Math.max(variant.stock, 1)) }).where(where);
  return { ok: true, lines: await linesOf(cartId) };
}

/** Шинэ төлөв: хадгалсан эсэх. Нэвтрээгүй бол null. */
export async function toggleWishlist(slug: string): Promise<boolean | null> {
  const user = await getUser();
  if (!user) return null;
  const parsed = z.string().min(1).max(200).parse(slug);
  const [product] = await db
    .select({ id: s.products.id })
    .from(s.products)
    .where(and(eq(s.products.slug, parsed), eq(s.products.status, "active")));
  if (!product) throw new Error("Product not found");

  const removed = await db
    .delete(s.wishlistItems)
    .where(and(eq(s.wishlistItems.userId, user.id), eq(s.wishlistItems.productId, product.id)))
    .returning();
  if (removed.length) return false;
  await db.insert(s.wishlistItems).values({ userId: user.id, productId: product.id }).onConflictDoNothing();
  return true;
}
