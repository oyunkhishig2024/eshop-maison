// Neon-ий `test` branch дээр, Verify mock-оор. DATABASE_URL_TEST байхгүй бол (CI) алгасна.
// Өөрийн үүсгэсэн хэрэглэгч, бараа, захиалгаа л устгана.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { and, eq, inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CheckoutInput } from "@/lib/checkout";
import { VerifyError, type VerifyClient } from "@/lib/verifymn/client";
import { mockClient } from "@/lib/verifymn/mock";
import { MOCK_CALLBACK_SECRET, signCallback } from "@/lib/verifymn/signature";

if (existsSync(".env")) process.loadEnvFile(".env");
const testUrl = process.env.DATABASE_URL_TEST;
const host = (url?: string) => url && new URL(url).hostname;
if (testUrl && [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].some((u) => host(u) === host(testUrl))) {
  throw new Error("DATABASE_URL_TEST нь хөгжүүлэлтийн DB-тэй ижил байна: тест ажиллуулахгүй.");
}

describe.skipIf(!testUrl)("төлбөрийн урсгал", () => {
  type Modules = {
    db: typeof import("@/db").db;
    s: typeof import("@/db/schema");
    place: typeof import("@/server/place-order");
    pay: typeof import("@/server/payments");
    callback: typeof import("@/app/api/verify/qpay/callback/route");
  };
  let m: Modules;
  const run = Date.now();
  const users: { id: string; email: string; name: string }[] = [];
  const productIds: number[] = [];
  const invoiceIds: string[] = [];

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: testUrl, VERIFY_MN_MODE: "mock", VERIFY_MN_CALLBACK_SECRET: "", VERIFY_MN_CALLBACK_SECRET_PREVIOUS: "" });
    m = {
      db: (await import("@/db")).db,
      s: await import("@/db/schema"),
      place: await import("@/server/place-order"),
      pay: await import("@/server/payments"),
      callback: await import("@/app/api/verify/qpay/callback/route"),
    };
  });

  afterAll(async () => {
    if (!m) return;
    const { db, s } = m;
    const ids = users.map((u) => u.id);
    if (ids.length) {
      const orders = await db.select({ id: s.orders.id }).from(s.orders).where(inArray(s.orders.userId, ids));
      if (orders.length) {
        const rows = await db.select({ invoiceId: s.payments.invoiceId }).from(s.payments).where(inArray(s.payments.orderId, orders.map((o) => o.id)));
        invoiceIds.push(...rows.flatMap((r) => r.invoiceId ?? []));
        await db.delete(s.orders).where(inArray(s.orders.userId, ids));
      }
      if (invoiceIds.length) await db.delete(s.paymentEvents).where(inArray(s.paymentEvents.invoiceId, invoiceIds));
      await db.delete(s.authUsers).where(inArray(s.authUsers.id, ids)); // сагс cascade
    }
    if (productIds.length) await db.delete(s.products).where(inArray(s.products.id, productIds));
  });

  /* ---------- туслах ---------- */

  async function variant(stock: number, priceMnt = 145_000) {
    const { db, s } = m;
    const [category] = await db.select({ id: s.categories.id }).from(s.categories).limit(1);
    const slug = `t-${run}-${productIds.length}`;
    const [product] = await db.insert(s.products).values({ slug, name: `Тест бараа ${slug}`, categoryId: category.id, status: "active" }).returning({ id: s.products.id });
    productIds.push(product.id);
    const [v] = await db.insert(s.productVariants).values({ productId: product.id, sku: slug, priceMnt, stock }).returning({ id: s.productVariants.id });
    return v.id;
  }

  async function buyer(variantId: number, qty = 1) {
    const { db } = m;
    const { sql } = await import("drizzle-orm");
    const user = { id: randomUUID(), email: `t-${run}-${users.length}@example.com`, name: "Тест" };
    await db.execute(sql`insert into neon_auth."user" (id, name, email, "emailVerified") values (${user.id}, ${user.name}, ${user.email}, false)`);
    users.push(user);
    await addToCart(user.id, variantId, qty);
    return user;
  }

  async function addToCart(userId: string, variantId: number, qty: number) {
    const { db, s } = m;
    const [cart] = await db.insert(s.carts).values({ userId }).onConflictDoUpdate({ target: s.carts.userId, set: { updatedAt: new Date() } }).returning({ id: s.carts.id });
    await db.insert(s.cartItems).values({ cartId: cart.id, variantId, qty });
  }

  const form: CheckoutInput = { name: "Бат", phone: "99112233", district: "Сүхбаатар", khoroo: "1", detail: "5-р байр", shippingMethod: "standard", receipt: "citizen", consumerNo: "", customerRegNo: "" };
  const deps = (verify: VerifyClient, appUrl = "https://shop.example") => ({ verify, appUrl, retryDelaysMs: [0, 0] });
  const stockOf = async (id: number) => (await m.db.select({ stock: m.s.productVariants.stock }).from(m.s.productVariants).where(eq(m.s.productVariants.id, id)))[0].stock;
  const orderOf = async (id: number) => (await m.db.select().from(m.s.orders).where(eq(m.s.orders.id, id)))[0];
  const ordersOf = (userId: string) => m.db.select().from(m.s.orders).where(eq(m.s.orders.userId, userId));
  const paidEvents = (orderId: number) => m.db.select().from(m.s.orderEvents).where(and(eq(m.s.orderEvents.orderId, orderId), eq(m.s.orderEvents.status, "paid")));
  const cartQty = async (userId: string) =>
    (await m.db.select({ qty: m.s.cartItems.qty }).from(m.s.cartItems).innerJoin(m.s.carts, eq(m.s.carts.id, m.s.cartItems.cartId)).where(eq(m.s.carts.userId, userId))).reduce((n, r) => n + r.qty, 0);
  const expireHold = async (orderId: number) => m.db.update(m.s.orders).set({ holdExpiresAt: new Date(Date.now() - 3600_000) }).where(eq(m.s.orders.id, orderId));

  async function order(user: { id: string; email: string }, verify: VerifyClient, input = form) {
    const placed = await m.place.placeOrder(user, input, deps(verify));
    if (!placed.ok) throw new Error(placed.error);
    const payment = (await m.pay.latestPayment(placed.orderId))!;
    return { orderId: placed.orderId, payment };
  }

  /* ---------- тестүүд ---------- */

  it("захиалга: үнэ DB-ээс, нөөц hold, нэхэмжлэх, callback хаяг", async () => {
    const mock = mockClient(new Map());
    const v = await variant(5);
    const user = await buyer(v, 2);
    const { orderId, payment } = await order(user, mock);
    expect(await orderOf(orderId)).toMatchObject({ status: "pending", subtotalMnt: 290_000, shippingMnt: 6_000, totalMnt: 296_000, taxMnt: 26_909 });
    expect(await stockOf(v)).toBe(3);
    expect(payment).toMatchObject({ status: "open", amountMnt: 296_000 });
    expect(JSON.parse(payment.requestBody)).toEqual({ amount: 296_000, description: `Maison ORD-${orderId}`, callbackUrl: `https://shop.example/api/verify/qpay/callback?order=${orderId}` });
    expect(payment.idempotencyKey.startsWith(`order-${orderId}-`)).toBe(true);
    expect(await cartQty(user.id)).toBe(2); // төлөх хүртэл сагсанд үлдэнэ
  });

  it("сүүлийн нэг барааг зэрэг авахад яг нэг нь амжилттай", async () => {
    const mock = mockClient(new Map());
    const v = await variant(1);
    const [a, b] = [await buyer(v), await buyer(v)];
    const results = await Promise.all([a, b].map((u) => m.place.placeOrder(u, form, deps(mock))));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ error: expect.stringContaining("дууссан") });
    expect(await stockOf(v)).toBe(0);
    expect((await ordersOf(a.id)).length + (await ordersOf(b.id)).length).toBe(1);
  });

  it("давхар дарахад нэг захиалга, нэг нэхэмжлэх; ижил сагсаар буцахад мөн адил", async () => {
    const mock = mockClient(new Map());
    const v = await variant(1);
    const user = await buyer(v);
    const results = await Promise.all([1, 2, 3].map(() => m.place.placeOrder(user, form, deps(mock))));
    expect(new Set(results.map((r) => (r.ok ? r.orderId : r.error))).size).toBe(1);
    const again = await m.place.placeOrder(user, { ...form, detail: "Шинэ хаяг 7" }, deps(mock));
    expect(again).toEqual(results[0]);
    const mine = await ordersOf(user.id);
    expect(mine).toHaveLength(1);
    expect(mine[0].shippingAddress.detail).toBe("Шинэ хаяг 7");
    expect(await stockOf(v)).toBe(0);
    expect(await m.db.select().from(m.s.payments).where(eq(m.s.payments.orderId, mine[0].id))).toHaveLength(1);
  });

  it("callback + polling + cron зэрэг: нэг л удаа paid, сагс цэвэрлэгдэнэ", async () => {
    const mock = mockClient(new Map());
    const v = await variant(5);
    const user = await buyer(v, 2);
    const { orderId, payment } = await order(user, mock);
    const { db, s } = m;
    await db.update(s.cartItems).set({ qty: 3 }).where(eq(s.cartItems.variantId, v)); // checkout-оос хойш нэг нэмсэн
    mock.pay(payment.invoiceId!, payment.amountMnt);
    const results = await Promise.all((["callback", "poll", "cron"] as const).map((source) => m.pay.checkPayment(payment.id, source, mock)));
    expect(results.map((r) => r.status)).toEqual(["paid", "paid", "paid"]);
    expect(await orderOf(orderId)).toMatchObject({ status: "paid", holdExpiresAt: null, paymentMethod: "QPay" });
    expect(await paidEvents(orderId)).toHaveLength(1);
    expect(await stockOf(v)).toBe(3); // hold аль хэдийн хассан: дахин хасахгүй
    expect(await cartQty(user.id)).toBe(1);
  });

  it("дүн зөрвөл paid болохгүй", async () => {
    const mock = mockClient(new Map());
    const { orderId, payment } = await order(await buyer(await variant(2)), mock);
    mock.pay(payment.invoiceId!, 100);
    expect((await m.pay.checkPayment(payment.id, "poll", mock)).status).toBe("amount_mismatch");
    expect((await orderOf(orderId)).status).toBe("pending");
  });

  it("callback ирэхгүй бол cron баталгаажуулна", async () => {
    const mock = mockClient(new Map());
    const { orderId, payment } = await order(await buyer(await variant(2)), mock);
    mock.pay(payment.invoiceId!, payment.amountMnt);
    await m.pay.reconcile(mock);
    expect((await orderOf(orderId)).status).toBe("paid");
  });

  it("нэхэмжлэхийн хариу алдагдвал ижил key-гээр давтаж, давхар нэхэмжлэхгүй", async () => {
    const store = new Map();
    const mock = mockClient(store);
    let calls = 0;
    const lossy: VerifyClient = {
      ...mock,
      getInvoice: mock.getInvoice,
      async createInvoice(body, key) {
        const created = await mock.createInvoice(body, key); // Verify дээр үүссэн ч хариу ирээгүй
        if (++calls === 1) throw new VerifyError(0, "NETWORK");
        return created;
      },
    };
    const { payment } = await order(await buyer(await variant(2)), lossy);
    expect(calls).toBe(2);
    expect(store.size).toBe(1);
    expect(payment.status).toBe("open");
  });

  it("зэрэгцээ хүсэлт нэхэмжлэхийг нээсэн бол алдсан нь захиалгыг цуцлахгүй", async () => {
    const mock = mockClient(new Map());
    const v = await variant(1);
    const user = await buyer(v);
    const busy: VerifyClient = {
      ...mock,
      getInvoice: mock.getInvoice,
      createInvoice: async () => {
        throw new VerifyError(409, "IDEMPOTENCY_IN_PROGRESS");
      },
    };
    const { orderId, payment } = await order(user, busy);
    expect(payment.status).toBe("creating");
    expect((await orderOf(orderId)).status).toBe("pending");

    // Нэг нь амжилттай нээсний дараа нөгөө нь timeout болно.
    const slowLoser: VerifyClient = {
      ...mock,
      getInvoice: mock.getInvoice,
      createInvoice: async () => {
        await m.pay.openInvoice(payment.id, mock, [0, 0]);
        throw new VerifyError(0, "NETWORK");
      },
    };
    expect(await m.pay.openInvoice(payment.id, slowLoser, [])).toEqual({ ok: true });
    expect((await m.pay.latestPayment(orderId))!.status).toBe("open");
    expect((await orderOf(orderId)).status).toBe("pending");
    expect(await stockOf(v)).toBe(0);
  });

  it("Verify унтарсан үед захиалга гацахгүй: нөөц буцаж, дахин оролдож болно", async () => {
    const v = await variant(1);
    const user = await buyer(v);
    const down: VerifyClient = {
      ...mockClient(new Map()),
      createInvoice: async () => {
        throw new VerifyError(424, "THIRD_PARTY");
      },
      getInvoice: async () => {
        throw new VerifyError(0, "NETWORK");
      },
    };
    const failed = await m.place.placeOrder(user, form, deps(down));
    expect(failed).toMatchObject({ ok: false, error: expect.stringContaining("Мөнгө хасагдаагүй") });
    expect(await stockOf(v)).toBe(1);
    expect((await ordersOf(user.id))[0].status).toBe("cancelled");
    await order(user, mockClient(new Map()));
    expect(await stockOf(v)).toBe(0);
  });

  it("hold дуусахад суллана; хожуу төлбөр нөөцтэй бол paid", async () => {
    const mock = mockClient(new Map());
    const v = await variant(1);
    const { orderId, payment } = await order(await buyer(v), mock);
    await expireHold(orderId);
    expect(await m.pay.releaseExpiredHolds(mock, { orderId })).toBe(true);
    expect(await orderOf(orderId)).toMatchObject({ status: "cancelled" });
    expect(await stockOf(v)).toBe(1);
    expect(await m.pay.releaseOrder(orderId, "дахин")).toBe(false); // нөөц хоёр удаа сэргэхгүй
    expect(await stockOf(v)).toBe(1);

    mock.pay(payment.invoiceId!, payment.amountMnt);
    expect(await m.pay.checkPayment(payment.id, "callback", mock)).toEqual({ status: "paid", stockChanged: true });
    expect((await orderOf(orderId)).status).toBe("paid");
    expect(await stockOf(v)).toBe(0);
  });

  it("хожуу төлбөр, нөөц дууссан бол paid_needs_refund", async () => {
    const mock = mockClient(new Map());
    const v = await variant(1);
    const first = await order(await buyer(v), mock);
    await expireHold(first.orderId);
    await m.pay.releaseExpiredHolds(mock, { orderId: first.orderId });
    await order(await buyer(v), mock); // өөр хүн сүүлчийнхийг авсан
    mock.pay(first.payment.invoiceId!, first.payment.amountMnt);
    expect((await m.pay.checkPayment(first.payment.id, "cron", mock)).status).toBe("paid_needs_refund");
    expect((await orderOf(first.orderId)).status).toBe("cancelled");
    expect(await stockOf(v)).toBe(0);
  });

  it("hold дууссан ч төлсөн байвал суллахгүй, paid болгоно", async () => {
    const mock = mockClient(new Map());
    const v = await variant(1);
    const { orderId, payment } = await order(await buyer(v), mock);
    mock.pay(payment.invoiceId!, payment.amountMnt);
    await expireHold(orderId);
    await m.pay.releaseExpiredHolds(mock, { orderId });
    expect((await orderOf(orderId)).status).toBe("paid");
    expect(await stockOf(v)).toBe(0);
  });

  it("сагс өөрчлөгдвөл өмнөх hold суллагдаж шинэ захиалга үүснэ", async () => {
    const mock = mockClient(new Map());
    const [v1, v2] = [await variant(1), await variant(1)];
    const user = await buyer(v1);
    const first = await order(user, mock);
    await addToCart(user.id, v2, 1);
    const second = await order(user, mock);
    expect(second.orderId).not.toBe(first.orderId);
    expect((await orderOf(first.orderId)).status).toBe("cancelled");
    expect([await stockOf(v1), await stockOf(v2)]).toEqual([0, 0]);
  });

  it("нэхэмжлэх EXPIRED бол expired; дараа нь төлөгдсөн нь мэдэгдвэл тооцно", async () => {
    const mock = mockClient(new Map());
    const { orderId, payment } = await order(await buyer(await variant(2)), mock);
    const expired: VerifyClient = { ...mock, createInvoice: mock.createInvoice, getInvoice: async (invoiceId) => ({ invoiceId, status: "EXPIRED", amount: payment.amountMnt }) };
    expect((await m.pay.checkPayment(payment.id, "cron", expired)).status).toBe("expired");
    mock.pay(payment.invoiceId!, payment.amountMnt);
    expect((await m.pay.checkPayment(payment.id, "callback", mock)).status).toBe("paid");
    expect((await orderOf(orderId)).status).toBe("paid");
  });

  it("callback route: буруу гарын үсэг 401, зөв бол paid, давтагдвал 200", async () => {
    // Route нь аппын (дундын) mock store-ийг хэрэглэнэ.
    const mock = mockClient();
    const { orderId, payment } = await order(await buyer(await variant(2)), mock);
    invoiceIds.push(payment.invoiceId!);
    const path = `/api/verify/qpay/callback?order=${orderId}&invoiceId=${payment.invoiceId}&status=PAID&amount=${payment.amountMnt}&paidAt=2026-10-12T06:31:02.000Z`;
    const call = (signed: string, sentPath = path) => {
      const t = Math.floor(Date.now() / 1000);
      return m.callback.GET(new NextRequest(`https://shop.example${sentPath}`, { headers: { "x-verify-signature": `t=${t},s=${signCallback(signed, t, sentPath)}` } }));
    };

    expect((await call("wrong")).status).toBe(401);
    // Зөв гарын үсэгтэй ч Verify төлөгдөөгүй гэвэл 503: callback-ийн үгэнд итгэхгүй.
    expect((await call(MOCK_CALLBACK_SECRET)).status).toBe(503);
    expect((await orderOf(orderId)).status).toBe("pending");
    mock.pay(payment.invoiceId!, payment.amountMnt);
    expect((await call(MOCK_CALLBACK_SECRET, path.replace(`order=${orderId}`, "order=1"))).status).toBe(404);
    expect((await call(MOCK_CALLBACK_SECRET)).status).toBe(200);
    expect((await call(MOCK_CALLBACK_SECRET)).status).toBe(200);
    expect(await paidEvents(orderId)).toHaveLength(1);
  });

  it("админы 100₮ туршилт: бараа, нөөцгүй, is_test", async () => {
    const mock = mockClient(new Map());
    const admin = await buyer(await variant(1));
    const placed = await m.place.placeTestOrder(admin, deps(mock));
    if (!placed.ok) throw new Error(placed.error);
    const payment = (await m.pay.latestPayment(placed.orderId))!;
    expect(await orderOf(placed.orderId)).toMatchObject({ isTest: true, totalMnt: 100, shippingMnt: 0 });
    mock.pay(payment.invoiceId!, 100);
    expect((await m.pay.checkPayment(payment.id, "poll", mock)).status).toBe("paid");
  });
});
