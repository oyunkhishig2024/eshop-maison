import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/catalog";
import { EXPRESS_SHIPPING_MNT, FREE_SHIPPING_MNT, STANDARD_SHIPPING_MNT } from "@/lib/constants";
import { isLegalSlug, LEGAL_DOCS, LEGAL_SLUGS } from "@/lib/legal";
import { productJsonLd } from "@/lib/seo";
import { formatMnt } from "@/lib/utils";

type Ld = { offers: Record<string, unknown>; image: string[] };
const all = (slug: (typeof LEGAL_SLUGS)[number]) => JSON.stringify(LEGAL_DOCS[slug]);

describe("legal", () => {
  it("гурван хуудас, зөвхөн мэдэгдэж буй slug", () => {
    expect([...LEGAL_SLUGS].sort()).toEqual(["privacy", "shipping-returns", "terms"]);
    expect(isLegalSlug("terms")).toBe(true);
    expect(isLegalSlug("admin")).toBe(false);
    expect(isLegalSlug("__proto__")).toBe(false);
  });

  it("хүргэлтийн төлбөр constants-тай таарна", () => {
    const s = all("shipping-returns");
    for (const n of [STANDARD_SHIPPING_MNT, EXPRESS_SHIPPING_MNT, FREE_SHIPPING_MNT]) expect(s).toContain(formatMnt(n));
  });

  it("бүртгэл устгах заавар UI-тай таарна: өөрөө устгана, и-мэйлээр биш", () => {
    for (const slug of ["terms", "privacy"] as const) {
      expect(all(slug)).toContain("Бүртгэл устгах");
      expect(all(slug)).not.toMatch(/и-мэйлээр.{0,40}устга|устгуулах хүсэлт/i);
    }
  });

  it("AI хэсэг, гуравдагч талууд бичигдсэн", () => {
    expect(all("terms")).toContain("AI стилист");
    for (const name of ["OpenAI", "Neon", "Vercel", "Verify.MN", "Fingerprint", "ImageKit", "Resend"]) expect(all("privacy")).toContain(name);
  });

  it("мэдэхгүй зүйл [хаалтанд] үлдсэн", () => {
    for (const slug of LEGAL_SLUGS) expect(all(slug)).toMatch(/\[[^\]]+\]/);
  });
});

const product: Product = {
  id: 1,
  slug: "x",
  name: "Аяга </script><b>",
  category: "c",
  categoryName: "Керамик",
  priceMnt: 100,
  rating: 4.5,
  reviewCount: 2,
  image: "/a.jpg",
  gallery: ["/a.jpg", "https://ik.imagekit.io/b.jpg"],
  stock: 3,
  isNew: false,
  description: "d",
  highlights: [],
  specs: [],
  variants: [
    { id: 1, sku: "S1", priceMnt: 100, stock: 3 },
    { id: 2, sku: "S2", priceMnt: 250, stock: 0 },
  ],
};

describe("productJsonLd", () => {
  it("MNT үнийн хүрээ, нөөц, бүрэн зургийн URL", () => {
    const ld = productJsonLd(product, false) as Ld;
    expect(ld.offers).toMatchObject({ "@type": "AggregateOffer", priceCurrency: "MNT", lowPrice: 100, highPrice: 250, availability: "https://schema.org/InStock" });
    expect(ld.image[0]).toMatch(/^https?:\/\/.+\/a\.jpg$/);
    expect(ld.image[1]).toBe("https://ik.imagekit.io/b.jpg");
  });

  it("үнэлгээ зөвхөн жинхэнэ сэтгэгдэл байгаа үед", () => {
    expect(productJsonLd(product, false)).not.toHaveProperty("aggregateRating");
    expect(productJsonLd({ ...product, reviewCount: 0 }, true)).not.toHaveProperty("aggregateRating");
    expect(productJsonLd(product, true)).toHaveProperty("aggregateRating.reviewCount", 2);
  });

  it("нөөцгүй бол OutOfStock, нэг үнэтэй бол Offer", () => {
    const ld = productJsonLd({ ...product, stock: 0, variants: [product.variants[0]] }, false) as Ld;
    expect(ld.offers).toMatchObject({ "@type": "Offer", price: 100, availability: "https://schema.org/OutOfStock" });
  });
});
