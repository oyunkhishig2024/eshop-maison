import type { Product } from "@/lib/catalog";
import { STORE_NAME } from "@/lib/constants";

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function organizationJsonLd() {
  return { "@context": "https://schema.org", "@type": "Organization", name: STORE_NAME, url: siteUrl() };
}

/**
 * Product + MNT offer. Үнэлгээ зөвхөн жинхэнэ сэтгэгдэл байгаа үед (hasReviews) орно: зохиомол үнэлгээ хайлтад гарахгүй.
 * Нөөцгүй хувилбар OutOfStock.
 */
export function productJsonLd(p: Product, hasReviews: boolean) {
  const url = `${siteUrl()}/products/${p.slug}`;
  const prices = p.variants.map((v) => v.priceMnt);
  const low = prices.length ? Math.min(...prices) : p.priceMnt;
  const high = prices.length ? Math.max(...prices) : p.priceMnt;
  const availability = `https://schema.org/${p.stock > 0 ? "InStock" : "OutOfStock"}`;
  const image = p.gallery.map((src) => (src.startsWith("http") ? src : `${siteUrl()}${src}`));
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    image,
    sku: p.variants[0]?.sku,
    brand: { "@type": "Brand", name: STORE_NAME },
    category: p.categoryName,
    url,
    offers:
      low === high
        ? { "@type": "Offer", url, priceCurrency: "MNT", price: low, availability }
        : { "@type": "AggregateOffer", url, priceCurrency: "MNT", lowPrice: low, highPrice: high, offerCount: p.variants.length, availability },
    ...(hasReviews && p.reviewCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating, reviewCount: p.reviewCount } } : {}),
  };
}
