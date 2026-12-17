import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getUser } from "@/lib/auth/session";
import { MAX_QTY, type CartLine } from "@/lib/cart";

// Зочны сагсыг httpOnly cart_id cookie-оор олно. Нэвтэрсэн хэрэглэгчийн сагсыг user id-аар олно;
// нэвтэрсний дараах эхний уншилт зочны сагсыг өөрийн болгох эсвэл нэгтгэнэ (auth hook хэрэггүй).

const COOKIE = "cart_id";
const uuid = z.uuid();

const unowned = (id: string) => and(eq(s.carts.id, id), isNull(s.carts.userId));
const ownedBy = async (userId: string) => (await db.select({ id: s.carts.id }).from(s.carts).where(eq(s.carts.userId, userId)))[0]?.id;

/** `create` нь зөвхөн server action-аас true: cookie бичих боломжтой газар. */
export async function findCart(create: boolean): Promise<string | null> {
  const [user, jar] = await Promise.all([getUser(), cookies()]);
  const cookieId = jar.get(COOKIE)?.value;
  // Cookie-гоор зөвхөн эзэнгүй сагсанд хүрнэ: хэрэглэгчийн сагсны id-г мэдсэн ч нээгдэхгүй.
  const guest = cookieId && uuid.safeParse(cookieId).success ? (await db.select({ id: s.carts.id }).from(s.carts).where(unowned(cookieId)))[0]?.id : undefined;

  if (!user) {
    if (guest || !create) return guest ?? null;
    const [cart] = await db.insert(s.carts).values({}).returning({ id: s.carts.id });
    jar.set(COOKIE, cart.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return cart.id;
  }

  let mine = await ownedBy(user.id);
  if (guest && !mine) {
    // Эхний нэвтрэлт: зочны сагс шууд түүнийх болно. Зэрэгцээ хүсэлт түрүүлсэн бол update хоосон буцна.
    const [claimed] = await db.update(s.carts).set({ userId: user.id, updatedAt: new Date() }).where(unowned(guest)).returning({ id: s.carts.id });
    mine = claimed?.id ?? (await ownedBy(user.id));
  } else if (guest && mine) {
    // Нэг statement: DELETE … RETURNING-ээр зөөдөг тул хоёр хүсэлт зэрэг нэгтгэсэн ч давхар тоолохгүй.
    await db.execute(sql`
      with moved as (
        delete from cart_items where cart_id = ${guest} and exists (select 1 from carts where id = ${guest} and user_id is null)
        returning variant_id, qty
      )
      insert into cart_items (cart_id, variant_id, qty) select ${mine}, variant_id, qty from moved
      on conflict (cart_id, variant_id) do update set qty = least(cart_items.qty + excluded.qty, ${MAX_QTY}::int)`);
    await db.delete(s.carts).where(unowned(guest));
  }
  if (cookieId) {
    try {
      jar.delete(COOKIE);
    } catch {
      // Render үед cookie бичих боломжгүй. Хуучин id нь эзэнтэй/устсан сагс заах тул үл тоогдоно.
    }
  }
  if (!mine && create) {
    const [cart] = await db
      .insert(s.carts)
      .values({ userId: user.id })
      .onConflictDoUpdate({ target: s.carts.userId, set: { updatedAt: new Date() } })
      .returning({ id: s.carts.id });
    mine = cart.id;
  }
  return mine ?? null;
}

export async function linesOf(cartId: string | null): Promise<CartLine[]> {
  if (!cartId) return [];
  const rows = await db
    .select({ slug: s.products.slug, color: s.productVariants.color, size: s.productVariants.size, qty: s.cartItems.qty })
    .from(s.cartItems)
    .innerJoin(s.productVariants, eq(s.productVariants.id, s.cartItems.variantId))
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(and(eq(s.cartItems.cartId, cartId), eq(s.products.status, "active")))
    .orderBy(asc(s.cartItems.createdAt), asc(s.cartItems.variantId));
  return rows.map((r) => ({ slug: r.slug, color: r.color ?? undefined, size: r.size ?? undefined, qty: r.qty }));
}

export async function getCartLines() {
  return linesOf(await findCart(false));
}

export async function getWishlistSlugs() {
  const user = await getUser();
  if (!user) return [];
  const rows = await db
    .select({ slug: s.products.slug })
    .from(s.wishlistItems)
    .innerJoin(s.products, eq(s.products.id, s.wishlistItems.productId))
    .where(and(eq(s.wishlistItems.userId, user.id), eq(s.products.status, "active")))
    .orderBy(asc(s.wishlistItems.createdAt));
  return rows.map((r) => r.slug);
}
