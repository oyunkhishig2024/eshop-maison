import type { MetadataRoute } from "next";
import { LEGAL_SLUGS } from "@/lib/legal";
import { siteUrl } from "@/lib/seo";
import { getCatalog } from "@/server/catalog";

// Зөвхөн нийтэд нээлттэй хуудас: active бараа, ангилал, legal. Admin, account, checkout орохгүй.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const { products, categories } = await getCatalog();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/products`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/categories/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({ url: `${base}/products/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...LEGAL_SLUGS.map((s) => ({ url: `${base}/legal/${s}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
