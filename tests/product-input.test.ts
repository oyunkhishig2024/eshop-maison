import { describe, expect, it } from "vitest";
import { parseProduct, type ProductInput } from "@/lib/product-input";
import { slugify } from "@/lib/slug";

describe("slugify", () => {
  it("монгол кирилл нэрийг латин болгоно", () => {
    expect(slugify("Ноолууран малгай")).toBe("nooluuran-malgai");
    expect(slugify("Мерино ноосон цамц")).toBe("merino-nooson-tsamts");
    expect(slugify("Өргөн Үүдэн  хаалга!")).toBe("urgun-uuden-khaalga");
  });
  it("үсэг, тоо бус тэмдэгтийг нэг зураас болгож, ирмэгийг тайрна", () => {
    expect(slugify("  --Arc Walnut / Side Table--  ")).toBe("arc-walnut-side-table");
    expect(slugify("!!!")).toBe("");
  });
  it("урт нэрийг тайрахдаа зураасаар төгсгөхгүй", () => {
    const slug = slugify("a".repeat(10) + " " + "b".repeat(10), 11);
    expect(slug).toBe("aaaaaaaaaa");
  });
});

const ok = (url: string) => url.startsWith("https://ik.imagekit.io/shop/") || /^\/images\/[\w.-]+$/.test(url);
const base = (): ProductInput => ({
  name: "Туршилт",
  slug: "test-product",
  description: "Тайлбар",
  highlights: [],
  categoryId: 1,
  brand: "Maison",
  tags: [],
  specs: [],
  colors: [],
  status: "draft",
  seoTitle: "",
  seoDescription: "",
  media: [],
  variants: [{ sku: "T-1", color: "", size: "", priceMnt: 1000, compareAtMnt: null, stock: 3, lowStockThreshold: 5 }],
});
const msgs = (input: unknown) => {
  const r = parseProduct(input, ok);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("барааны форм", () => {
  it("зөв ноорог хүлээн авна; хоосон өнгө, хэмжээг null болгоно", () => {
    const r = parseProduct(base(), ok);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.variants[0]).toMatchObject({ color: null, size: null });
  });

  it("зураг зөвхөн манай ImageKit эсвэл /images/ зам", () => {
    for (const url of ["https://evil.example/x.jpg", "http://ik.imagekit.io/shop/x.jpg", "javascript:alert(1)", "//ik.imagekit.io/shop/x.jpg"]) {
      expect(msgs({ ...base(), media: [{ type: "image", url, alt: "" }] }), url).toHaveLength(1);
    }
    expect(msgs({ ...base(), media: [{ type: "image", url: "https://ik.imagekit.io/shop/maison/a.jpg", alt: "" }, { type: "image", url: "/images/p-a.jpg", alt: "" }] })).toEqual([]);
  });

  it("зураг ≤10, видео ≤1", () => {
    const img = (i: number) => ({ type: "image" as const, url: `/images/p-${i}.jpg`, alt: "" });
    expect(msgs({ ...base(), media: Array.from({ length: 11 }, (_, i) => img(i)) }).join()).toContain("10");
    const video = { type: "video" as const, url: "/images/v.mp4", alt: "" };
    expect(msgs({ ...base(), media: [video, { ...video, url: "/images/w.mp4" }] }).join()).toContain("Видео");
  });

  it("SKU, өнгө/хэмжээний давхардал, хуучин үнэ", () => {
    const v = base().variants![0];
    expect(msgs({ ...base(), variants: [v, { ...v, size: "M" }] }).join()).toContain("давхцсан");
    expect(msgs({ ...base(), variants: [v, { ...v, sku: "t-1", size: "M" }] }).join()).toContain("SKU");
    expect(msgs({ ...base(), variants: [{ ...v, compareAtMnt: 1000 }] }).join()).toContain("Хуучин үнэ");
    expect(msgs({ ...base(), variants: [{ ...v, priceMnt: 0 }] })).not.toEqual([]);
    expect(msgs({ ...base(), variants: [{ ...v, stock: -1 }] })).not.toEqual([]);
    expect(msgs({ ...base(), variants: [{ ...v, stock: 1.5 }] })).not.toEqual([]);
  });

  it("өнгөтэй бараанд хувилбар бүр бүртгэлтэй өнгөтэй байна", () => {
    const v = base().variants![0];
    const colors = [{ name: "Шар", hex: "#ffcc00" }];
    expect(msgs({ ...base(), colors, variants: [v] }).join()).toContain("өнгөө сонгоно");
    expect(msgs({ ...base(), colors, variants: [{ ...v, color: "Хар" }] }).join()).toContain("нэмээгүй");
    expect(msgs({ ...base(), colors, variants: [{ ...v, color: "Шар" }] })).toEqual([]);
    expect(msgs({ ...base(), colors: [{ name: "Шар", hex: "yellow" }] })).not.toEqual([]);
    // өнгөний зураг галерейд байх албагүй, гэхдээ манай хадгалалтаас байх ёстой
    const shade = (image: string) => ({ ...base(), colors: [{ name: "Шар", hex: "#ffcc00", image }], variants: [{ ...v, color: "Шар" }] });
    expect(msgs(shade("/images/p-only-for-color.jpg"))).toEqual([]);
    expect(msgs(shade("https://evil.example/x.jpg")).join()).toContain("Өнгөний зургийн хаяг");
  });

  it("slug-ийн хэлбэр", () => {
    for (const slug of ["Bad Slug", "ү-slug", "-a", "a--b", ""]) expect(msgs({ ...base(), slug }), slug).not.toEqual([]);
  });

  it("нийтлэхийн өмнө хувилбар, зураг, тайлбар заавал", () => {
    expect(msgs({ ...base(), status: "active" }).join()).toContain("зураг");
    expect(msgs({ ...base(), status: "active", variants: [], media: [{ type: "image", url: "/images/a.jpg", alt: "" }] }).join()).toContain("хувилбар");
    expect(msgs({ ...base(), status: "active", description: "", media: [{ type: "image", url: "/images/a.jpg", alt: "" }] }).join()).toContain("тайлбар");
    expect(msgs({ ...base(), status: "active", media: [{ type: "image", url: "/images/a.jpg", alt: "" }] })).toEqual([]);
  });
});
