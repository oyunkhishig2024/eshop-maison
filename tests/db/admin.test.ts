// Neon-ий `test` branch дээр, Verify mock-оор. DATABASE_URL_TEST байхгүй бол (CI) алгасна.
// Захиалгын төлөв, буцаалт, нөөц, eBarimt. Өөрийн үүсгэсэн мөрийг л устгана.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CheckoutInput } from "@/lib/checkout";
import type { VerifyClient } from "@/lib/verifymn/client";
import { mockClient, newReceipts } from "@/lib/verifymn/mock";

if (existsSync(".env")) process.loadEnvFile(".env");
const testUrl = process.env.DATABASE_URL_TEST;
const host = (url?: string) => url && new URL(url).hostname;
if (testUrl && [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].some((u) => host(u) === host(testUrl))) {
  throw new Error("DATABASE_URL_TEST нь хөгжүүлэлтийн DB-тэй ижил байна: тест ажиллуулахгүй.");
}

describe.skipIf(!testUrl)("админ: төлөв, буцаалт, нөөц, eBarimt", () => {
  type Modules = {
    db: typeof import("@/db").db;
    s: typeof import("@/db/schema");
    place: typeof import("@/server/place-order");
    pay: typeof import("@/server/payments");
    refunds: typeof import("@/server/refunds");
    fulfillment: typeof import("@/server/fulfillment");
    inventory: typeof import("@/server/inventory");
    ebarimt: typeof import("@/server/ebarimt");
  };
  let m: Modules;
  const run = Date.now();
  const admin = { name: "Тест админ" };
  const users: string[] = [];
  const productIds: number[] = [];
  const mock = mockClient(new Map(), newReceipts());

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: testUrl, VERIFY_MN_MODE: "mock", VERIFY_MN_CALLBACK_SECRET: "", EBARIMT_ENABLED: "true" });
    m = {
      db: (await import("@/db")).db,
      s: await import("@/db/schema"),
      place: await import("@/server/place-order"),
      pay: await import("@/server/payments"),
      refunds: await import("@/server/refunds"),
      fulfillment: await import("@/server/fulfillment"),
      inventory: await import("@/server/inventory"),
      ebarimt: await import("@/server/ebarimt"),
    };
  });

  afterAll(async () => {
    if (!m) return;
    const { db, s } = m;
    if (users.length) {
      const ids = (await db.select({ id: s.orders.id }).from(s.orders).where(inArray(s.orders.userId, users))).map((o) => o.id);
      if (ids.length) {
        const invoices = (await db.select({ invoiceId: s.payments.invoiceId }).from(s.payments).where(inArray(s.payments.orderId, ids))).flatMap((r) => r.invoiceId ?? []);
        await db.delete(s.orders).where(inArray(s.orders.id, ids));
        if (invoices.length) await db.delete(s.paymentEvents).where(inArray(s.paymentEvents.invoiceId, invoices));
      }
      await db.delete(s.authUsers).where(inArray(s.authUsers.id, users));
    }
    if (productIds.length) await db.delete(s.products).where(inArray(s.products.id, productIds));
  });

  /* ---------- туслах ---------- */

  const form = (receipt: "citizen" | "organization" = "citizen"): CheckoutInput => ({ name: "Бат", phone: "99112233", district: "Сүхбаатар", khoroo: "1", detail: "5-р байр", shippingMethod: "standard", receipt, consumerNo: "", customerRegNo: receipt === "organization" ? "1234567" : "" });

  async function variant(stock: number, priceMnt = 145_000) {
    const { db, s } = m;
    const [category] = await db.select({ id: s.categories.id }).from(s.categories).limit(1);
    const slug = `a-${run}-${productIds.length}`;
    const [product] = await db.insert(s.products).values({ slug, name: `Тест ${slug}`, categoryId: category.id, status: "active" }).returning({ id: s.products.id });
    productIds.push(product.id);
    const [v] = await db.insert(s.productVariants).values({ productId: product.id, sku: slug, priceMnt, stock }).returning({ id: s.productVariants.id });
    return v.id;
  }

  /** Сагстай шинэ хэрэглэгч, төлөгдсөн захиалга. */
  async function paidOrder(variantId: number, qty = 1, verify: VerifyClient = mock, receipt: "citizen" | "organization" = "citizen") {
    const { db, s } = m;
    const user = { id: randomUUID(), email: `a-${run}-${users.length}@example.com`, name: "Тест" };
    await db.execute(sql`insert into neon_auth."user" (id, name, email, "emailVerified") values (${user.id}, ${user.name}, ${user.email}, false)`);
    users.push(user.id);
    const [cart] = await db.insert(s.carts).values({ userId: user.id }).returning({ id: s.carts.id });
    await db.insert(s.cartItems).values({ cartId: cart.id, variantId, qty });
    const placed = await m.place.placeOrder(user, form(receipt), { verify, appUrl: "https://shop.example", retryDelaysMs: [0, 0] });
    if (!placed.ok) throw new Error(placed.error);
    const payment = (await m.pay.latestPayment(placed.orderId))!;
    mock.pay(payment.invoiceId!, payment.amountMnt);
    await m.pay.checkPayment(payment.id, "poll", mock);
    return placed.orderId;
  }

  const orderOf = async (id: number) => (await m.db.select().from(m.s.orders).where(eq(m.s.orders.id, id)))[0];
  const itemsOf = (id: number) => m.db.select().from(m.s.orderItems).where(eq(m.s.orderItems.orderId, id));
  const stockOf = async (id: number) => (await m.db.select({ stock: m.s.productVariants.stock }).from(m.s.productVariants).where(eq(m.s.productVariants.id, id)))[0].stock;
  const receiptsOf = (id: number) => m.db.select().from(m.s.ebarimtReceipts).where(eq(m.s.ebarimtReceipts.orderId, id)).orderBy(m.s.ebarimtReceipts.id);
  const refund = (orderId: number, amountMnt: number, ref: string, restock: { itemId: number; qty: number }[] = []) => m.refunds.refundOrder(admin, { orderId, amountMnt, reason: "Тест", method: "Банкны шилжүүлэг", bankReference: `${run}-${ref}`, restock });

  /* ---------- төлөв ---------- */

  it("төлөв нэг алхмаар урагшилна; алгассан, ухарсан, давтсан шилжилт татгалзагдана", async () => {
    const id = await paidOrder(await variant(3));
    expect(await m.fulfillment.advanceOrder(admin, { orderId: id, to: "delivered" })).toMatchObject({ ok: false });
    expect(await m.fulfillment.advanceOrder(admin, { orderId: id, to: "processing" })).toMatchObject({ ok: true });
    expect(await m.fulfillment.advanceOrder(admin, { orderId: id, to: "processing" })).toMatchObject({ ok: false }); // давхар дарсан
    expect(await m.fulfillment.advanceOrder(admin, { orderId: id, to: "shipped", carrier: "Өөрийн жолооч", trackingNumber: "T-1" })).toMatchObject({ ok: true });
    expect(await orderOf(id)).toMatchObject({ status: "shipped", carrier: "Өөрийн жолооч", trackingNumber: "T-1" });
    expect(await m.fulfillment.advanceOrder(admin, { orderId: id, to: "delivered" })).toMatchObject({ ok: true });
    expect(await m.fulfillment.advanceOrder(admin, { orderId: id, to: "processing" })).toMatchObject({ ok: false });
    const events = await m.db.select({ status: m.s.orderEvents.status }).from(m.s.orderEvents).where(eq(m.s.orderEvents.orderId, id));
    expect(events.map((e) => e.status).slice(-4)).toEqual(["paid", "processing", "shipped", "delivered"]);
  });

  it("зэрэг дарсан давхар шилжилт: яг нэг нь амжилттай", async () => {
    const id = await paidOrder(await variant(3));
    const results = await Promise.all([1, 2, 3].map(() => m.fulfillment.advanceOrder(admin, { orderId: id, to: "processing" })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("төлөгдөөгүй захиалгыг админ цуцлахад нөөц сэргэнэ; төлөгдсөнийг цуцлахгүй", async () => {
    const { db, s } = m;
    const v = await variant(4);
    const paid = await paidOrder(v, 1);
    expect(await m.fulfillment.cancelPendingOrder(admin, paid, mock)).toMatchObject({ ok: false });
    const user = { id: randomUUID(), email: `a-${run}-c@example.com`, name: "Тест" };
    await db.execute(sql`insert into neon_auth."user" (id, name, email, "emailVerified") values (${user.id}, ${user.name}, ${user.email}, false)`);
    users.push(user.id);
    const [cart] = await db.insert(s.carts).values({ userId: user.id }).returning({ id: s.carts.id });
    await db.insert(s.cartItems).values({ cartId: cart.id, variantId: v, qty: 2 });
    const placed = await m.place.placeOrder(user, form(), { verify: mock, appUrl: "https://shop.example", retryDelaysMs: [0, 0] });
    if (!placed.ok) throw new Error(placed.error);
    expect(await stockOf(v)).toBe(1);
    expect(await m.fulfillment.cancelPendingOrder(admin, placed.orderId, mock)).toMatchObject({ ok: true });
    expect(await stockOf(v)).toBe(3);
    expect((await orderOf(placed.orderId)).status).toBe("cancelled");
  });

  /* ---------- буцаалт ---------- */

  it("буцаалт нийт дүнгээс хэтрэхгүй; хэсэгчилсэн → бүтэн", async () => {
    const id = await paidOrder(await variant(3), 1); // 145,000 + 6,000
    expect(await refund(id, 151_001, "x1")).toMatchObject({ ok: false });
    expect(await refund(id, 0, "x2")).toMatchObject({ ok: false });
    expect(await refund(id, 50_000, "x3")).toMatchObject({ ok: true, status: "partially_refunded" });
    expect(await refund(id, 101_001, "x4")).toMatchObject({ ok: false });
    expect(await refund(id, 101_000, "x5")).toMatchObject({ ok: true, status: "refunded" });
    expect(await orderOf(id)).toMatchObject({ status: "refunded", refundedMnt: 151_000 });
    expect(await refund(id, 1, "x6")).toMatchObject({ ok: false });
  });

  it("зэрэгцээ буцаалт нийлбэрээрээ хэтрэхгүй", async () => {
    const id = await paidOrder(await variant(3));
    const results = await Promise.all([0, 1, 2, 3].map((i) => refund(id, 60_000, `p${i}`)));
    expect(results.filter((r) => r.ok)).toHaveLength(2); // 151,000-аас 2 × 60,000
    expect((await orderOf(id)).refundedMnt).toBe(120_000);
  });

  it("гүйлгээний дугаар давхцахгүй", async () => {
    const [a, b] = [await paidOrder(await variant(3)), await paidOrder(await variant(3))];
    expect(await refund(a, 1_000, "same")).toMatchObject({ ok: true });
    expect(await refund(b, 1_000, "same")).toMatchObject({ ok: false });
    expect((await orderOf(b)).refundedMnt).toBe(0);
  });

  it("нөөц: сонгосон мөрийг л, нэг л удаа сэргээнэ", async () => {
    const [v1, v2] = [await variant(5), await variant(5)];
    const { db, s } = m;
    const id = await paidOrder(v1, 2);
    // нэг захиалгад хоёр мөр: хоёр дахь мөрийг шууд нэмнэ
    const [first] = await itemsOf(id);
    const copy: Partial<typeof first> = { ...first, variantId: v2, qty: 1 };
    delete copy.id;
    const [second] = await db.insert(s.orderItems).values(copy as Omit<typeof first, "id">).returning();
    expect(await stockOf(v1)).toBe(3);
    expect(await refund(id, 10_000, "r1", [{ itemId: first.id, qty: 3 }])).toMatchObject({ ok: false }); // 2-оос их
    expect(await refund(id, 10_000, "r2", [{ itemId: first.id, qty: 1 }])).toMatchObject({ ok: true, stockChanged: true });
    expect(await stockOf(v1)).toBe(4);
    expect(await stockOf(v2)).toBe(5); // сонгоогүй мөр хөдлөөгүй
    expect(await refund(id, 10_000, "r3", [{ itemId: first.id, qty: 2 }])).toMatchObject({ ok: false }); // 1 л үлдсэн
    expect(await refund(id, 10_000, "r4", [{ itemId: first.id, qty: 1 }, { itemId: second.id, qty: 1 }])).toMatchObject({ ok: true });
    expect(await stockOf(v1)).toBe(5);
    expect(await stockOf(v2)).toBe(6);
    expect(await refund(id, 1_000, "r5", [{ itemId: first.id, qty: 1 }])).toMatchObject({ ok: false });
    expect((await itemsOf(id)).find((i) => i.id === first.id)?.restockedQty).toBe(2);
  });

  it("нөөцгүйн улмаас цуцлагдсан (paid_needs_refund) захиалгыг бүтнээр нь, нөөцгүйгээр буцаана", async () => {
    const { db, s } = m;
    const v = await variant(2);
    const id = await paidOrder(v, 1);
    // хожуу төлбөрийн үр дүнг дуурайлгана: захиалга цуцлагдсан, төлбөр paid_needs_refund
    await db.update(s.orders).set({ status: "cancelled" }).where(eq(s.orders.id, id));
    await db.update(s.payments).set({ status: "paid_needs_refund" }).where(eq(s.payments.orderId, id));
    const [item] = await itemsOf(id);
    const before = await stockOf(v);
    expect(await refund(id, 1_000, "n1")).toMatchObject({ ok: false }); // хэсэгчилсэн болохгүй
    expect(await refund(id, 151_000, "n2", [{ itemId: item.id, qty: 1 }])).toMatchObject({ ok: false }); // нөөц аль хэдийн буцсан
    expect(await refund(id, 151_000, "n3")).toMatchObject({ ok: true, status: "refunded" });
    expect(await stockOf(v)).toBe(before);
  });

  /* ---------- нөөц ---------- */

  it("админы нөөц засвар: hold-ын дараа хуучин утгаар дарахгүй", async () => {
    const v = await variant(10);
    expect(await m.inventory.setStock(v, 10, 12)).toEqual({ ok: true, stock: 12 });
    expect(await m.inventory.setStock(v, 10, 99)).toMatchObject({ ok: false, current: 12 });
    expect(await stockOf(v)).toBe(12);
  });

  /* ---------- eBarimt ---------- */

  it("баримт нэг л удаа гарна; сугалаа DB-д хадгалагдахгүй", async () => {
    const receipts = newReceipts();
    const verify = mockClient(new Map(), receipts);
    const id = await paidOrder(await variant(3));
    const deps = { verify, enabled: true };
    const first = await m.ebarimt.syncReceipt(id, deps, "customer");
    expect(first).toMatchObject({ state: "issued" });
    expect(first.lottery).toBeTruthy();
    const second = await m.ebarimt.syncReceipt(id, deps, "customer");
    expect(second.state).toBe("issued");
    expect(second.lottery ?? null).toBeNull();
    expect(receipts.byDdtd.size).toBe(1);
    const [row] = await receiptsOf(id);
    expect(JSON.stringify(row)).not.toContain(first.lottery!);
    expect(row).toMatchObject({ status: "issued", amountMnt: 151_000 });
  });

  it("RESULT_UNKNOWN: ижил key-ээр давтана, шинэ баримт үүсэхгүй", async () => {
    const receipts = newReceipts();
    const verify = mockClient(new Map(), receipts);
    const id = await paidOrder(await variant(3));
    verify.failNext("issue", 424, "RESULT_UNKNOWN", true);
    expect(await m.ebarimt.syncReceipt(id, { verify, enabled: true }, "customer")).toMatchObject({ state: "unknown" });
    const [unknown] = await receiptsOf(id);
    expect(unknown.status).toBe("result_unknown");
    // админ шууд дахин оролдоно: ижил key
    expect(await m.ebarimt.syncReceipt(id, { verify, enabled: true }, "admin")).toMatchObject({ state: "issued" });
    const rows = await receiptsOf(id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "issued", idempotencyKey: unknown.idempotencyKey });
    expect(receipts.byDdtd.size).toBe(1);
  });

  it("хэсэгчилсэн буцаалтад баримтыг цуцлаад үлдсэн дүнгээр дахин гаргана; бүтэн буцаалтад цуцлаад дуусна", async () => {
    const receipts = newReceipts();
    const verify = mockClient(new Map(), receipts);
    const id = await paidOrder(await variant(3));
    const deps = { verify, enabled: true };
    await m.ebarimt.syncReceipt(id, deps, "customer");
    await refund(id, 51_000, "e1");
    await m.ebarimt.syncReceipt(id, deps, "admin");
    let rows = await receiptsOf(id);
    expect(rows.map((r) => [r.status, r.amountMnt])).toEqual([["returned", 151_000], ["issued", 100_000]]);
    await refund(id, 100_000, "e2");
    await m.ebarimt.syncReceipt(id, deps, "admin");
    rows = await receiptsOf(id);
    expect(rows.map((r) => r.status)).toEqual(["returned", "returned"]);
  });

  it("төлбөргүй (seed) захиалгад баримт гарахгүй", async () => {
    const { db, s } = m;
    const [seeded] = await db.select({ id: s.orders.id }).from(s.orders).where(sql`not exists (select 1 from payments p where p.order_id = orders.id)`).limit(1);
    if (!seeded) return;
    const verify = mockClient(new Map(), newReceipts());
    expect(await m.ebarimt.syncReceipt(seeded.id, { verify, enabled: true }, "admin")).toMatchObject({ state: "not_needed" });
    expect(await receiptsOf(seeded.id)).toHaveLength(0);
  });
});
