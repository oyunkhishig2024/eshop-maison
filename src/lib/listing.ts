// Жагсаалтын filter-ууд URL-д амьдарна. Цэвэр функцууд: server дээр дуудна, тестэлнэ.
import { z } from "zod";
import { PRICE_RANGES, SORTS, type Category, type Color, type Product } from "@/lib/catalog";

export type SearchParams = Record<string, string | string[] | undefined>;

const first = z.preprocess((v) => [v].flat()[0] ?? "", z.string());
const many = z
  .preprocess((v) => (v === undefined ? [] : [v].flat()), z.array(z.string().max(60)))
  .transform((a) => [...new Set(a)].slice(0, 20))
  .catch([]);

// URL-ийг хүн гараар өөрчилж болно: буруу утгыг алдаа болгохгүй, үл тооно.
const schema = z.object({
  q: first.transform((s) => s.trim().slice(0, 100)),
  category: many,
  price: first.pipe(z.enum(PRICE_RANGES.map(([v]) => v))).or(z.literal("")).catch(""),
  color: many,
  size: many,
  rating: first.transform(Number).pipe(z.union([z.literal(4.8), z.literal(4.5)])).or(z.literal(0)).catch(0),
  inStock: first.transform((v) => v === "1"),
  sort: first.pipe(z.enum(SORTS.map(([v]) => v))).catch("featured"),
  page: first.transform(Number).pipe(z.int().min(1)).catch(1),
});

export type Filters = z.output<typeof schema>;

export const parseFilters = (sp: SearchParams): Filters =>
  schema.parse({ q: sp.q, category: sp.category, price: sp.price, color: sp.color, size: sp.size, rating: sp.rating, inStock: sp.inStock, sort: sp.sort, page: sp.page });

export function applyFilters(f: Filters, pool: Product[]): Product[] {
  let r = pool;
  if (f.category.length) r = r.filter((p) => f.category.includes(p.category));
  if (f.price) {
    const [min, max] = f.price.split("-").map(Number);
    r = r.filter((p) => p.priceMnt >= min && (!max || p.priceMnt < max));
  }
  if (f.color.length) r = r.filter((p) => p.colors?.some((c) => f.color.includes(c.name)));
  // Дууссан размерийг «байгаа» гэж тооцохгүй.
  if (f.size.length) r = r.filter((p) => p.sizes?.some((s) => f.size.includes(s) && !p.soldOutSizes?.includes(s)));
  if (f.rating) r = r.filter((p) => p.rating >= f.rating);
  if (f.inStock) r = r.filter((p) => p.stock > 0);

  const sorted = [...r];
  if (f.sort === "newest") sorted.sort((a, b) => Number(b.isNew) - Number(a.isNew));
  if (f.sort === "price-asc") sorted.sort((a, b) => a.priceMnt - b.priceMnt);
  if (f.sort === "price-desc") sorted.sort((a, b) => b.priceMnt - a.priceMnt);
  if (f.sort === "rating") sorted.sort((a, b) => b.rating - a.rating);
  return sorted;
}

const SIZE_ORDER = ["XS", "S", "M", "L", "XL"];
const sizeRank = (s: string) => (SIZE_ORDER.includes(s) ? SIZE_ORDER.indexOf(s) : SIZE_ORDER.length);

export const sortSizes = (sizes: Iterable<string>) => [...sizes].sort((a, b) => sizeRank(a) - sizeRank(b));

export type Facets = {
  categories: { slug: string; name: string; count: number }[];
  colors: Color[];
  sizes: string[];
};

export function facetsFor(pool: Product[], categories: Category[]): Facets {
  const colors = new Map(pool.flatMap((p) => p.colors ?? []).map((c) => [c.name, c]));
  return {
    categories: categories.map((c) => ({ slug: c.slug, name: c.name, count: pool.filter((p) => p.category === c.slug).length })),
    colors: [...colors.values()],
    sizes: sortSizes(new Set(pool.flatMap((p) => p.sizes ?? []))),
  };
}

export function paginate<T>(items: T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages);
  return { pages, page: current, shown: items.slice((current - 1) * size, current * size) };
}
