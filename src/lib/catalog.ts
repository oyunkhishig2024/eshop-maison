// Дэлгүүрийн client-д аюулгүй төрөл, тогтмол, туслахууд. Өгөгдөл src/server/catalog.ts-ээс ирнэ.
import type { Color } from "@/db/schema";

export type { Color };

/** Үүнээс цөөн үлдвэл «Сүүлийн N» гэж харуулна. */
export const LOW_STOCK = 5;
export const PAGE_SIZE = 9;

/** [URL утга "min-max" (₮, max орохгүй), нэр] */
export const PRICE_RANGES = [
  ["0-250000", "250,000₮ хүртэл"],
  ["250000-500000", "250,000 – 500,000₮"],
  ["500000-1000000", "500,000 – 1,000,000₮"],
  ["1000000-", "1,000,000₮-өөс дээш"],
] as const;

export const SORTS = [
  ["featured", "Онцлох"],
  ["newest", "Шинэ нь эхэндээ"],
  ["price-asc", "Үнэ: багаас их"],
  ["price-desc", "Үнэ: ихээс бага"],
  ["rating", "Үнэлгээ өндөр"],
] as const;

export const RATINGS = [4.8, 4.5] as const;

export type Variant = {
  id: number;
  sku: string;
  color?: string;
  size?: string;
  priceMnt: number;
  compareAtMnt?: number;
  stock: number;
};

export type Product = {
  id: number;
  slug: string;
  name: string;
  category: string; // ангиллын slug
  categoryName: string;
  priceMnt: number; // хамгийн хямд хувилбар
  compareAtMnt?: number;
  rating: number;
  reviewCount: number;
  image: string;
  gallery: string[];
  video?: string;
  colors?: Color[];
  sizes?: string[];
  soldOutSizes?: string[];
  stock: number; // бүх хувилбарын нийлбэр
  isNew: boolean;
  description: string;
  highlights: string[];
  specs: [label: string, value: string][];
  variants: Variant[];
  seoTitle?: string;
  seoDescription?: string;
};

export type Category = { id: number; slug: string; name: string; image: string; blurb: string; count: number };
export type Catalog = { products: Product[]; categories: Category[] };

/** Хайлтын шууд санал гаргахад client рүү илгээх хөнгөн жагсаалт. */
export type SearchItem = Pick<Product, "slug" | "name" | "categoryName" | "image" | "priceMnt"> & { text: string };

export const toSearchItem = (p: Product): SearchItem => ({
  slug: p.slug,
  name: p.name,
  categoryName: p.categoryName,
  image: p.image,
  priceMnt: p.priceMnt,
  text: [p.name, p.categoryName, p.description, ...(p.colors?.map((c) => c.name) ?? [])].join(" ").toLocaleLowerCase("mn"),
});

/** Үг бүр нь нэр, ангилал, тайлбар эсвэл өнгөнд орсон байх. Нэрээр таарсан нь эхэнд. */
export function searchItems<T extends Pick<SearchItem, "name" | "text">>(q: string, pool: T[]): T[] {
  const words = q.toLocaleLowerCase("mn").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const inName = (p: T) => words.filter((w) => p.name.toLocaleLowerCase("mn").includes(w)).length;
  return pool.filter((p) => words.every((w) => p.text.includes(w))).sort((a, b) => inName(b) - inName(a));
}
