import "server-only";
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";

export const PRODUCTS_PAGE_SIZE = 25;
const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function listAdminProducts(input: { q: string; status: s.ProductStatus | "all"; page: number }) {
  await requireAdmin("/admin/products");
  const term = input.q.trim().slice(0, 80);
  const like = `%${escapeLike(term)}%`;
  const where = and(
    input.status === "all" ? undefined : eq(s.products.status, input.status),
    term ? or(ilike(s.products.name, like), ilike(s.products.slug, like), sql`exists (select 1 from product_variants v where v.product_id = ${s.products.id} and v.sku ilike ${like})`) : undefined,
  );
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: s.products.id,
        name: s.products.name,
        slug: s.products.slug,
        status: s.products.status,
        category: s.categories.name,
        image: sql<string | null>`(select m.url from product_media m where m.product_id = ${s.products.id} and m.type = 'image' order by m.position, m.id limit 1)`,
        variants: sql<number>`(select count(*)::int from product_variants v where v.product_id = ${s.products.id})`,
        stock: sql<number>`(select coalesce(sum(v.stock), 0)::int from product_variants v where v.product_id = ${s.products.id})`,
        minPrice: sql<number | null>`(select min(v.price_mnt) from product_variants v where v.product_id = ${s.products.id})`,
        updatedAt: s.products.updatedAt,
      })
      .from(s.products)
      .innerJoin(s.categories, eq(s.categories.id, s.products.categoryId))
      .where(where)
      .orderBy(desc(s.products.updatedAt), desc(s.products.id))
      .limit(PRODUCTS_PAGE_SIZE)
      .offset((Math.max(1, input.page) - 1) * PRODUCTS_PAGE_SIZE),
    db.select({ n: count() }).from(s.products).where(where),
  ]);
  return { rows, total: total.n, pages: Math.max(1, Math.ceil(total.n / PRODUCTS_PAGE_SIZE)) };
}

export const listCategoryOptions = async () => {
  await requireAdmin("/admin/products");
  return db.select({ id: s.categories.id, name: s.categories.name, slug: s.categories.slug }).from(s.categories).orderBy(asc(s.categories.position));
};

export async function getAdminProduct(rawId: string) {
  await requireAdmin(`/admin/products/${encodeURIComponent(rawId)}`);
  if (!/^\d{1,9}$/.test(rawId)) return undefined;
  const id = Number(rawId);
  const [product] = await db.select().from(s.products).where(eq(s.products.id, id));
  if (!product) return undefined;
  const [variants, media] = await Promise.all([
    db.select().from(s.productVariants).where(eq(s.productVariants.productId, id)).orderBy(asc(s.productVariants.position), asc(s.productVariants.id)),
    db.select().from(s.productMedia).where(eq(s.productMedia.productId, id)).orderBy(asc(s.productMedia.position), asc(s.productMedia.id)),
  ]);
  return { product, variants, media };
}

/** Архивлах эсвэл төлөв солих. Бараа устгахгүй: захиалгын түүх хэвээр үлдэнэ. */
export async function archiveProduct(id: number, status: s.ProductStatus): Promise<{ ok: true; version: string } | { ok: false; error: string }> {
  await requireAdmin("/admin/products");
  if (status === "active") {
    const [check] = await db
      .select({
        variants: sql<number>`(select count(*)::int from product_variants v where v.product_id = ${s.products.id})`,
        images: sql<number>`(select count(*)::int from product_media m where m.product_id = ${s.products.id} and m.type = 'image')`,
      })
      .from(s.products)
      .where(eq(s.products.id, id));
    if (!check) return { ok: false, error: "Бараа олдсонгүй." };
    if (!check.variants || !check.images) return { ok: false, error: "Нийтлэхийн өмнө хувилбар, зураг нэмнэ үү." };
  }
  const [row] = await db.update(s.products).set({ status, updatedAt: new Date() }).where(eq(s.products.id, id)).returning({ updatedAt: s.products.updatedAt });
  return row ? { ok: true, version: row.updatedAt.toISOString() } : { ok: false, error: "Бараа олдсонгүй." };
}
