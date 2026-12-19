// Neon-ий `test` branch дээр. DATABASE_URL_TEST байхгүй бол (CI) алгасна. Өөрийн үүсгэсэн мөрийг л устгана.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (existsSync(".env")) process.loadEnvFile(".env");
const testUrl = process.env.DATABASE_URL_TEST;
const host = (url?: string) => url && new URL(url).hostname;
if (testUrl && [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].some((u) => host(u) === host(testUrl))) {
  throw new Error("DATABASE_URL_TEST нь хөгжүүлэлтийн DB-тэй ижил байна: тест ажиллуулахгүй.");
}

describe.skipIf(!testUrl)("сэтгэгдэл", () => {
  type Modules = { db: typeof import("@/db").db; s: typeof import("@/db/schema"); reviews: typeof import("@/server/reviews") };
  let m: Modules;
  let categoryId: number;
  const run = Date.now();
  const users: string[] = [];
  const productIds: number[] = [];

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: testUrl, VERIFY_MN_MODE: "mock" });
    m = { db: (await import("@/db")).db, s: await import("@/db/schema"), reviews: await import("@/server/reviews") };
    categoryId = (await m.db.select({ id: m.s.categories.id }).from(m.s.categories).limit(1))[0].id;
  });

  afterAll(async () => {
    if (!m) return;
    if (users.length) {
      await m.db.delete(m.s.orders).where(inArray(m.s.orders.userId, users));
      await m.db.delete(m.s.authUsers).where(inArray(m.s.authUsers.id, users)); // сэтгэгдэл cascade
    }
    if (productIds.length) await m.db.delete(m.s.products).where(inArray(m.s.products.id, productIds));
  });

  async function product() {
    const slug = `rv-${run}-${productIds.length}`;
    const [p] = await m.db.insert(m.s.products).values({ slug, name: `Тест ${slug}`, categoryId, status: "draft" }).returning({ id: m.s.products.id });
    productIds.push(p.id);
    return p.id;
  }
  async function user(name = "Hannah Wells") {
    const u = { id: randomUUID(), name, email: `rv-${run}-${users.length}@example.com` };
    await m.db.execute(sql`insert into neon_auth."user" (id, name, email, "emailVerified") values (${u.id}, ${u.name}, ${u.email}, false)`);
    users.push(u.id);
    return u;
  }
  /** `events`: захиалгын түүх. Төлөв нь сүүлийн үйл явдал. */
  async function order(userId: string, productId: number, events: s_OrderStatus[]) {
    const { db, s } = m;
    const [o] = await db.insert(s.orders).values({ userId, email: "x@example.com", phone: "99112233", status: events.at(-1)!, subtotalMnt: 1000, totalMnt: 1000, shippingAddress: { name: "T", phone: "1", city: "УБ", district: "", khoroo: "", detail: "" }, isTest: true }).returning({ id: s.orders.id });
    await db.insert(s.orderItems).values({ orderId: o.id, productId, name: "Тест", sku: `S-${o.id}`, imageUrl: "/images/a.jpg", unitPriceMnt: 1000, qty: 1 });
    for (const status of events) await db.insert(s.orderEvents).values({ orderId: o.id, status });
    return o.id;
  }
  type s_OrderStatus = import("@/db/schema").OrderStatus;
  const rating = async (id: number) => (await m.db.select({ avg: m.s.products.ratingAvg, count: m.s.products.ratingCount }).from(m.s.products).where(eq(m.s.products.id, id)))[0];
  const input = (productId: number, over: Partial<{ rating: number; title: string; body: string }> = {}) => ({ productId, rating: 5, title: "Сайн", body: "Маш сайн чанартай бараа байлаа.", ...over });

  it("хүргэгдээгүй захиалгатай, захиалгагүй хүн бичиж чадахгүй", async () => {
    const [p, u, stranger] = [await product(), await user(), await user()];
    await order(u.id, p, ["pending", "paid", "shipped"]);
    expect(await m.reviews.saveReview(u, input(p))).toMatchObject({ ok: false });
    expect(await m.reviews.saveReview(stranger, input(p))).toMatchObject({ ok: false });
    expect(await rating(p)).toEqual({ avg: 0, count: 0 });
  });

  it("хүргэгдсэн (хэсэгчлэн буцаасан ч) захиалгатай бол бичнэ; нэр товчлогдож, дундаж тооцогдоно", async () => {
    const [p, a, b] = [await product(), await user("Hannah Wells"), await user("Бат Батаа")];
    await order(a.id, p, ["pending", "paid", "delivered", "partially_refunded"]);
    await order(b.id, p, ["pending", "paid", "delivered"]);
    expect(await m.reviews.saveReview(a, input(p, { rating: 4 }))).toEqual({ ok: true });
    expect(await m.reviews.saveReview(b, input(p, { rating: 5 }))).toEqual({ ok: true });
    expect(await rating(p)).toEqual({ avg: 4.5, count: 2 });
    const names = (await m.db.select({ n: m.s.reviews.authorName }).from(m.s.reviews).where(eq(m.s.reviews.productId, p))).map((r) => r.n).sort();
    expect(names).toEqual(["Hannah W.", "Бат Б."]);
  });

  it("бараа бүрд нэг: дахин бичвэл шинэчилнэ, дундаж зөв", async () => {
    const [p, u] = [await product(), await user()];
    await order(u.id, p, ["paid", "delivered"]);
    await m.reviews.saveReview(u, input(p, { rating: 1, title: "Муу" }));
    await m.reviews.saveReview(u, input(p, { rating: 5, title: "Сайн болсон" }));
    const rows = await m.db.select().from(m.s.reviews).where(eq(m.s.reviews.productId, p));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ rating: 5, title: "Сайн болсон" });
    expect(await rating(p)).toEqual({ avg: 5, count: 1 });
  });

  it("зэрэг илгээсэн сэтгэгдэл нэг мөр үлдээнэ", async () => {
    const [p, u] = [await product(), await user()];
    await order(u.id, p, ["paid", "delivered"]);
    await Promise.all([1, 2, 3, 4].map((n) => m.reviews.saveReview(u, input(p, { rating: n }))));
    expect(await m.db.select().from(m.s.reviews).where(eq(m.s.reviews.productId, p))).toHaveLength(1);
    expect((await rating(p)).count).toBe(1);
  });

  it("захиалгын сэтгэгдлийн төлөв: зөвхөн өөрийн, хүргэгдсэн захиалгад", async () => {
    const [p, u, other] = [await product(), await user(), await user()];
    const delivered = await order(u.id, p, ["paid", "delivered"]);
    const open = await order(u.id, p, ["paid", "processing"]);
    await m.reviews.saveReview(u, input(p));
    expect((await m.reviews.getOrderReviewState(u.id, delivered)).delivered).toBe(true);
    expect((await m.reviews.getOrderReviewState(u.id, delivered)).mine.get(p)).toMatchObject({ rating: 5 });
    expect((await m.reviews.getOrderReviewState(u.id, open)).delivered).toBe(false);
    expect((await m.reviews.getOrderReviewState(other.id, delivered)).delivered).toBe(false);
  });
});
