import { describe, expect, it } from "vitest";
import { searchItems, toSearchItem, type Product } from "@/lib/catalog";
import { applyFilters, facetsFor, paginate, parseFilters, sortSizes } from "@/lib/listing";

const product = (over: Partial<Product>): Product => ({
  id: 1,
  slug: "p",
  name: "Бараа",
  category: "ceramics",
  categoryName: "Керамик",
  priceMnt: 100_000,
  rating: 4.6,
  reviewCount: 3,
  image: "/x.jpg",
  gallery: ["/x.jpg"],
  stock: 5,
  isNew: false,
  description: "",
  highlights: [],
  specs: [],
  variants: [],
  ...over,
});

const vase = product({ id: 1, slug: "vase", name: "Элсэн ваар", priceMnt: 240_000, rating: 4.9 });
const sweater = product({
  id: 2,
  slug: "sweater",
  name: "Меринос цамц",
  category: "knitwear",
  categoryName: "Ноосон хувцас",
  priceMnt: 345_000,
  colors: [{ name: "Овъёосон шар", hex: "#d8ccbb" }],
  sizes: ["S", "XL"],
  soldOutSizes: ["XL"],
  isNew: true,
});
const chair = product({ id: 3, slug: "chair", name: "Сандал", category: "living", priceMnt: 1_000_000, stock: 0, description: "Ваарны дэргэд" });
const pool = [vase, sweater, chair];
const slugs = (sp: Parameters<typeof parseFilters>[0]) => applyFilters(parseFilters(sp), pool).map((p) => p.slug);

describe("parseFilters", () => {
  it("хоосон URL-д анхны утга өгнө", () => {
    expect(parseFilters({})).toEqual({ q: "", category: [], price: "", color: [], size: [], rating: 0, inStock: false, sort: "featured", page: 1 });
  });

  it("URL-ийн утгыг сэргээнэ", () => {
    const f = parseFilters({ q: "  ваар ", category: ["ceramics", "living"], price: "0-250000", size: "S", rating: "4.8", inStock: "1", sort: "price-desc", page: "2" });
    expect(f).toEqual({ q: "ваар", category: ["ceramics", "living"], price: "0-250000", color: [], size: ["S"], rating: 4.8, inStock: true, sort: "price-desc", page: 2 });
  });

  it("буруу утгыг алдаа болгохгүй, үл тооно", () => {
    const f = parseFilters({ price: "1-2", rating: "abc", sort: "drop table", page: "-3", category: "x".repeat(500), q: "a".repeat(500) });
    expect(f).toMatchObject({ price: "", rating: 0, sort: "featured", page: 1, category: [] });
    expect(f.q).toHaveLength(100);
  });
});

describe("applyFilters", () => {
  it("ангилал, үнэ, өнгөөр шүүнэ", () => {
    expect(slugs({ category: "knitwear" })).toEqual(["sweater"]);
    expect(slugs({ price: "0-250000" })).toEqual(["vase"]);
    expect(slugs({ price: "1000000-" })).toEqual(["chair"]);
    expect(slugs({ color: "Овъёосон шар" })).toEqual(["sweater"]);
  });

  it("дууссан размерийг байгаад тооцохгүй", () => {
    expect(slugs({ size: "S" })).toEqual(["sweater"]);
    expect(slugs({ size: "XL" })).toEqual([]);
  });

  it("нөөц, үнэлгээ, эрэмбэ", () => {
    expect(slugs({ inStock: "1" })).toEqual(["vase", "sweater"]);
    expect(slugs({ rating: "4.8" })).toEqual(["vase"]);
    expect(slugs({ sort: "price-desc" })).toEqual(["chair", "sweater", "vase"]);
    expect(slugs({ sort: "newest" })[0]).toBe("sweater");
  });
});

describe("facets, хуудаслалт, хайлт", () => {
  it("facet-ийг байгаа бараанаас гаргана", () => {
    const facets = facetsFor(pool, [{ id: 1, slug: "ceramics", name: "Керамик", image: "", blurb: "", count: 1 }]);
    expect(facets.categories).toEqual([{ slug: "ceramics", name: "Керамик", count: 1 }]);
    expect(facets.colors.map((c) => c.name)).toEqual(["Овъёосон шар"]);
    expect(facets.sizes).toEqual(["S", "XL"]);
    expect(sortSizes(["XL", "XXL", "XS", "M"])).toEqual(["XS", "M", "XL", "XXL"]);
  });

  it("байхгүй хуудсыг сүүлийн хуудас болгоно", () => {
    expect(paginate([1, 2, 3, 4, 5], 9, 2)).toEqual({ pages: 3, page: 3, shown: [5] });
    expect(paginate([], 1, 9)).toEqual({ pages: 1, page: 1, shown: [] });
  });

  it("кирилл хайлт: том жижиг үсэг үл харгалзана, нэрээр таарсан нь эхэнд", () => {
    const index = pool.map(toSearchItem);
    expect(searchItems("ВААР", index).map((p) => p.slug)).toEqual(["vase", "chair"]);
    expect(searchItems("   ", index)).toEqual([]);
  });
});
