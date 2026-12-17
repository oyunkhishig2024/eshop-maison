import "server-only";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import * as s from "@/db/schema";
import { searchItems, toSearchItem, type Catalog, type Category, type Product, type Variant } from "@/lib/catalog";
import { sortSizes } from "@/lib/listing";

// Бүх уншилт "products" tag-тай кэштэй. Нөөц, бараа өөрчилдөг код бүр энэ tag-ийг шинэчилнэ
// (server action-д updateTag, route handler-д revalidateTag).
// Бүх каталогийг 4 жижиг query-гээр уншиж JS-д угсарна; ~1000 бараанаас хэтэрвэл SQL-д шүүж, хуудаслана.

/** Бүх төлөвийн бараа. Дэлгүүр зөвхөн getCatalog()-оор авна: draft, archived гадагш гарахгүй. */
async function getAllProducts(): Promise<{ products: (Product & { status: s.ProductStatus })[]; categories: Omit<Category, "count">[] }> {
  "use cache";
  cacheTag("products");
  cacheLife("hours");

  const [cats, rows, variants, media] = await Promise.all([
    db.select().from(s.categories).orderBy(asc(s.categories.position)),
    db.select().from(s.products).orderBy(asc(s.products.position), asc(s.products.id)),
    db.select().from(s.productVariants).orderBy(asc(s.productVariants.position), asc(s.productVariants.id)),
    db.select().from(s.productMedia).orderBy(asc(s.productMedia.position), asc(s.productMedia.id)),
  ]);

  const catById = new Map(cats.map((c) => [c.id, c]));
  const products = rows.map((p) => {
    const vs = variants
      .filter((v) => v.productId === p.id)
      .map(
        (v): Variant => ({
          id: v.id,
          sku: v.sku,
          color: v.color ?? undefined,
          size: v.size ?? undefined,
          priceMnt: v.priceMnt,
          compareAtMnt: v.compareAtMnt ?? undefined,
          stock: v.stock,
        }),
      );
    const images = media.filter((m) => m.productId === p.id && m.type === "image").map((m) => m.url);
    const sizes = sortSizes(new Set(vs.flatMap((v) => (v.size ? [v.size] : []))));
    const cheapest = vs.reduce<Variant | undefined>((a, v) => (!a || v.priceMnt < a.priceMnt ? v : a), undefined);
    const cat = catById.get(p.categoryId)!;
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: cat.slug,
      categoryName: cat.name,
      priceMnt: cheapest?.priceMnt ?? 0,
      compareAtMnt: cheapest?.compareAtMnt,
      rating: p.ratingAvg,
      reviewCount: p.ratingCount,
      image: images[0] ?? cat.imageUrl,
      gallery: images.length ? images : [cat.imageUrl],
      video: media.find((m) => m.productId === p.id && m.type === "video")?.url,
      colors: p.colors.length ? p.colors : undefined,
      sizes: sizes.length ? sizes : undefined,
      soldOutSizes: sizes.filter((size) => vs.filter((v) => v.size === size).every((v) => v.stock === 0)),
      stock: vs.reduce((n, v) => n + v.stock, 0),
      isNew: p.tags.includes("new-arrival"),
      description: p.description,
      highlights: p.highlights,
      specs: p.specs,
      variants: vs,
      status: p.status,
    };
  });

  const categories = cats.map((c) => ({ id: c.id, slug: c.slug, name: c.name, image: c.imageUrl, blurb: c.description }));
  return { products, categories };
}

/** Худалдан авагчид харагдах зүйл: зөвхөн active бараа. */
export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheTag("products");
  cacheLife("hours");

  const all = await getAllProducts();
  const products: Product[] = all.products.filter((p) => p.status === "active");
  const categories = all.categories.map((c) => ({ ...c, count: products.filter((p) => p.category === c.slug).length }));
  return { products, categories };
}

export async function getProduct(slug: string) {
  return (await getCatalog()).products.find((p) => p.slug === slug);
}

export async function getSearchIndex() {
  return (await getCatalog()).products.map(toSearchItem);
}

/**
 * Postgres-ийн үр дүн эхэнд (full-text + бичгийн алдааг pg_trgm-ээр), дараа нь ангилал, өнгөний нэрээр таарсан.
 * Монгол үгэнд stemming байхгүй тул 'simple' тохиргоо.
 */
export async function searchCatalog(q: string): Promise<Product[]> {
  "use cache";
  cacheTag("products");
  cacheLife("hours");

  const { products } = await getCatalog();
  const query = sql`websearch_to_tsquery('simple', ${q})`;
  const similarity = sql`word_similarity(${q}, ${s.products.name})`;
  const hits = await db
    .select({ id: s.products.id })
    .from(s.products)
    .where(and(eq(s.products.status, "active"), or(sql`${s.products.searchTsv} @@ ${query}`, sql`${similarity} >= 0.4`)))
    .orderBy(sql`ts_rank(${s.products.searchTsv}, ${query}) desc`, sql`${similarity} desc`);
  const loose = searchItems(q, products.map((p) => ({ ...toSearchItem(p), id: p.id })));
  const ids = [...new Set([...hits.map((h) => h.id), ...loose.map((p) => p.id)])];
  return ids.flatMap((id) => products.find((p) => p.id === id) ?? []);
}

export async function getProductReviews(productId: number) {
  "use cache";
  cacheTag("products", `reviews:${productId}`);
  cacheLife("hours");

  const rows = await db.select().from(s.reviews).where(eq(s.reviews.productId, productId)).orderBy(desc(s.reviews.createdAt));
  const reviews = rows.map((r) => ({ id: r.id, name: r.authorName, rating: r.rating, date: r.createdAt.toISOString(), title: r.title, body: r.body }));
  // Од тус бүрийн хувь, 5 → 1
  const breakdown = [5, 4, 3, 2, 1].map((n) => (rows.length ? Math.round((rows.filter((r) => r.rating === n).length / rows.length) * 100) : 0));
  return { reviews, breakdown };
}
