// Neon-ий `test` branch дээр. DATABASE_URL_TEST байхгүй бол (CI) алгасна. Өөрийн үүсгэсэн бараа, захиалгыг л устгана.
import { existsSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SaveInput } from "@/server/product-save";

if (existsSync(".env")) process.loadEnvFile(".env");
const testUrl = process.env.DATABASE_URL_TEST;
const host = (url?: string) => url && new URL(url).hostname;
if (testUrl && [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].some((u) => host(u) === host(testUrl))) {
  throw new Error("DATABASE_URL_TEST нь хөгжүүлэлтийн DB-тэй ижил байна: тест ажиллуулахгүй.");
}

describe.skipIf(!testUrl)("барааны хадгалалт", () => {
  type Modules = { db: typeof import("@/db").db; s: typeof import("@/db/schema"); save: typeof import("@/server/product-save") };
  let m: Modules;
  let categoryId: number;
  const run = Date.now();
  const ids: number[] = [];

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: testUrl, VERIFY_MN_MODE: "mock" });
    m = { db: (await import("@/db")).db, s: await import("@/db/schema"), save: await import("@/server/product-save") };
    categoryId = (await m.db.select({ id: m.s.categories.id }).from(m.s.categories).limit(1))[0].id;
  });

  afterAll(async () => {
    if (m && ids.length) {
      const used = (await m.db.select({ id: m.s.orderItems.orderId }).from(m.s.orderItems).where(inArray(m.s.orderItems.productId, ids))).map((r) => r.id);
      if (used.length) await m.db.delete(m.s.orders).where(inArray(m.s.orders.id, used));
      await m.db.delete(m.s.products).where(inArray(m.s.products.id, ids));
    }
  });

  const variant = (sku: string, over: Partial<SaveInput["variants"][number]> = {}) => ({ sku: `${sku}-${run}`, color: null, size: null, priceMnt: 1000, compareAtMnt: null, stock: 5, lowStockThreshold: 5, ...over });
  const input = (slug: string, over: Partial<SaveInput> = {}): SaveInput => ({
    name: "Тест", slug: `${slug}-${run}`, description: "", highlights: [], categoryId, brand: "", tags: [], specs: [], colors: [], status: "draft", seoTitle: null, seoDescription: null, media: [], variants: [variant("A", { sku: `A-${slug}-${run}` })], ...over,
  });
  async function create(slug: string, over: Partial<SaveInput> = {}) {
    const r = await m.save.saveProduct(input(slug, over));
    if (!r.ok) throw new Error(r.error);
    ids.push(r.id);
    return r;
  }
  const stocks = async (id: number) => Object.fromEntries((await m.db.select().from(m.s.productVariants).where(eq(m.s.productVariants.productId, id))).map((v) => [v.sku.split("-")[0], v.stock]));

  it("шинээр үүсгэж, зураг/хувилбарын дарааллыг хадгална", async () => {
    const r = await create("order", { media: [{ type: "image", url: "/images/b.jpg", alt: "B" }, { type: "image", url: "/images/a.jpg", alt: "A" }], variants: [variant("X", { size: "S" }), variant("Y", { size: "M" })] });
    const media = await m.db.select().from(m.s.productMedia).where(eq(m.s.productMedia.productId, r.id)).orderBy(m.s.productMedia.position);
    expect(media.map((x) => x.alt)).toEqual(["B", "A"]);
    expect(r.variants.map((v) => v.sku.split("-")[0])).toEqual(["X", "Y"]);
  });

  it("slug, SKU давхцвал татгалзаж, юу ч хадгалахгүй", async () => {
    await create("dup", { variants: [variant("A")] });
    expect(await m.save.saveProduct(input("dup", { variants: [variant("Z")] }))).toMatchObject({ ok: false, error: expect.stringContaining("slug") });
    expect(await m.save.saveProduct(input("dup2", { variants: [variant("A")] }))).toMatchObject({ ok: false, error: expect.stringContaining("SKU") });
    expect(await m.db.select().from(m.s.products).where(eq(m.s.products.slug, `dup2-${run}`))).toHaveLength(0);
  });

  it("өөр хүн хооронд нь хадгалсан бол (version) татгалзана", async () => {
    const r = await create("ver");
    const first = await m.save.saveProduct({ ...input("ver"), id: r.id, version: r.version, name: "Нэг" });
    expect(first.ok).toBe(true);
    expect(await m.save.saveProduct({ ...input("ver"), id: r.id, version: r.version, name: "Хоёр" })).toMatchObject({ ok: false, error: expect.stringContaining("өөр хүн") });
  });

  it("нөөц: өөрчилсөн бол л, хуучин утга таарвал л шинэчилнэ; hold-ыг дарж бичихгүй", async () => {
    const r = await create("cas");
    const [v] = r.variants;
    const [row] = await m.db.select().from(m.s.productVariants).where(eq(m.s.productVariants.id, v.id));
    const edit = (over: Partial<SaveInput["variants"][number]>): SaveInput => ({ ...input("cas"), id: r.id, version: r.version, variants: [{ ...variant("A", { sku: v.sku }), id: v.id, expectedStock: 5, ...over }] });

    // хэн нэгэн 2 ширхэг худалдан авлаа (hold) → 3
    await m.db.update(m.s.productVariants).set({ stock: 3 }).where(eq(m.s.productVariants.id, row.id));
    expect(await m.save.saveProduct(edit({ stock: 9 }))).toMatchObject({ ok: false, error: expect.stringContaining("нөөц өөрчлөгдсөн") });
    expect((await stocks(r.id)).A).toBe(3);

    // нөөцөд хүрээгүй засвар (үнэ) hold-ын дараах 3-ыг хэвээр үлдээнэ
    const fresh = (await m.db.select({ u: m.s.products.updatedAt }).from(m.s.products).where(eq(m.s.products.id, r.id)))[0].u.toISOString();
    expect(await m.save.saveProduct({ ...edit({ priceMnt: 2000 }), version: fresh })).toMatchObject({ ok: true });
    expect((await stocks(r.id)).A).toBe(3);
  });

  it("захиалгад орсон хувилбарыг устгахгүй, орээгүйг устгана", async () => {
    const r = await create("del", { variants: [variant("K", { size: "S" }), variant("D", { size: "M" })] });
    const [keep, drop] = r.variants;
    const { db, s } = m;
    const [order] = await db.insert(s.orders).values({ email: "t@example.com", phone: "99112233", subtotalMnt: 1000, totalMnt: 1000, shippingAddress: { name: "T", phone: "1", city: "УБ", district: "", khoroo: "", detail: "" }, isTest: true }).returning({ id: s.orders.id });
    await db.insert(s.orderItems).values({ orderId: order.id, productId: r.id, variantId: drop.id, name: "Тест", sku: drop.sku, imageUrl: "/images/a.jpg", unitPriceMnt: 1000, qty: 1 });
    const onlyKeep = (id = r.id, version = r.version): SaveInput => ({ ...input("del"), id, version, variants: [{ ...variant("K"), id: keep.id, expectedStock: 5 }] });
    expect(await m.save.saveProduct(onlyKeep())).toMatchObject({ ok: false, error: expect.stringContaining("захиалгад орсон") });
    await db.delete(s.orderItems).where(eq(s.orderItems.orderId, order.id));
    expect(await m.save.saveProduct(onlyKeep())).toMatchObject({ ok: true });
    expect(Object.keys(await stocks(r.id))).toEqual(["K"]);
    await db.delete(s.orders).where(eq(s.orders.id, order.id)); // afterAll захиалгыг order_items-ээр олдог тул энд өөрөө цэвэрлэнэ
  });

  it("хоёр хувилбарын өнгө/хэмжээг солихдоо unique зөрчихгүй", async () => {
    const r = await create("swap", { colors: [{ name: "Шар", hex: "#ffcc00" }], variants: [variant("S1", { color: "Шар", size: "S" }), variant("S2", { color: "Шар", size: "M" })] });
    const [a, b] = r.variants;
    const swapped: SaveInput = { ...input("swap"), id: r.id, version: r.version, colors: [{ name: "Шар", hex: "#ffcc00" }], variants: [{ ...variant("S1", { color: "Шар", size: "M" }), id: a.id, expectedStock: 5 }, { ...variant("S2", { color: "Шар", size: "S" }), id: b.id, expectedStock: 5 }] };
    expect(await m.save.saveProduct(swapped)).toMatchObject({ ok: true });
  });
});
