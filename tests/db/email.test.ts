// Neon-ий `test` branch дээр. DATABASE_URL_TEST байхгүй бол (CI) алгасна. Өөрийн үүсгэсэн мөрийг л устгана.
import { existsSync } from "node:fs";
import { eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (existsSync(".env")) process.loadEnvFile(".env");
const testUrl = process.env.DATABASE_URL_TEST;
const host = (url?: string) => url && new URL(url).hostname;
if (testUrl && [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].some((u) => host(u) === host(testUrl))) {
  throw new Error("DATABASE_URL_TEST нь хөгжүүлэлтийн DB-тэй ижил байна: тест ажиллуулахгүй.");
}

describe.skipIf(!testUrl)("и-мэйл outbox", () => {
  type Modules = { db: typeof import("@/db").db; s: typeof import("@/db/schema"); email: typeof import("@/server/email") };
  type Mail = import("@/server/email").Mail;
  let m: Modules;
  const run = Date.now();
  const tag = `t${run}`;
  const orderIds: number[] = [];

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: testUrl, VERIFY_MN_MODE: "mock", NEXT_PUBLIC_APP_URL: "https://shop.test" });
    m = { db: (await import("@/db")).db, s: await import("@/db/schema"), email: await import("@/server/email") };
  });

  afterAll(async () => {
    if (!m) return;
    await m.db.delete(m.s.emailLog).where(like(m.s.emailLog.ref, `%${tag}%`));
    if (orderIds.length) await m.db.delete(m.s.orders).where(inArray(m.s.orders.id, orderIds));
  });

  async function order(email: string) {
    const [o] = await m.db
      .insert(m.s.orders)
      .values({ email, phone: "99112233", status: "shipped", subtotalMnt: 100000, shippingMnt: 0, totalMnt: 100000, shippingAddress: { name: "Т", phone: "99112233", city: "Улаанбаатар", district: "Сүхбаатар", khoroo: "3", detail: "7" } })
      .returning({ id: m.s.orders.id });
    orderIds.push(o.id);
    await m.db.insert(m.s.orderItems).values({ orderId: o.id, name: "Туршилтын бараа", sku: `E-${o.id}`, imageUrl: "/images/p-speckled-mug-set.jpg", unitPriceMnt: 100000, qty: 1 });
    return o.id;
  }
  const rowOf = async (kind: "shipped" | "delivered" | "invoice_failed", ref: string) =>
    (await m.db.select().from(m.s.emailLog).where(sql`${m.s.emailLog.kind} = ${kind} and ${m.s.emailLog.ref} = ${ref}`))[0];
  const recorder = (result: (n: number) => Awaited<ReturnType<import("@/server/email").Transport>>) => {
    const calls: { mail: Mail; key: string }[] = [];
    return { calls, transport: async (mail: Mail, key: string) => (calls.push({ mail, key }), result(calls.length)) };
  };

  it("ижил (kind, ref) хоёр удаа дараалалд орохгүй", async () => {
    const id = await order(`buyer-${tag}-a@gmail.com`);
    await m.email.enqueueEmail(m.db, { kind: "shipped", ref: `order:${id}:${tag}`, orderId: id });
    await m.email.enqueueEmail(m.db, { kind: "shipped", ref: `order:${id}:${tag}`, orderId: id });
    expect(await m.db.select().from(m.s.emailLog).where(eq(m.s.emailLog.orderId, id))).toHaveLength(1);
  });

  it("нэг удаа илгээж, зөв хаяг, гарчиг, idempotency key-тэй; дахин ажиллуулахад дахин илгээхгүй", async () => {
    const id = await order(`buyer-${tag}-b@gmail.com`);
    const ref = `order:${id}:${tag}`;
    await m.email.enqueueEmail(m.db, { kind: "shipped", ref, orderId: id });
    const { calls, transport } = recorder(() => ({ ok: true, id: "re_1" }));
    await m.email.flushEmails({ transport, adminTo: "admin@gmail.com" });
    await m.email.flushEmails({ transport, adminTo: "admin@gmail.com" });
    const mine = calls.filter((c) => c.key === `shipped:${ref}`);
    expect(mine).toHaveLength(1);
    expect(mine[0].mail.to).toBe(`buyer-${tag}-b@gmail.com`);
    expect(mine[0].mail.subject).toContain(`ORD-${id}`);
    expect(mine[0].mail.html).toContain("Туршилтын бараа");
    expect(mine[0].mail.text).toContain(`ORD-${id}`);
    expect(await rowOf("shipped", ref)).toMatchObject({ status: "sent", providerId: "re_1", toEmail: `buyer-${tag}-b@gmail.com`, attempts: 1 });
  });

  it("туршилтын (example.com) хаяг болон тохируулаагүй үед илгээхгүй: skipped", async () => {
    const seed = await order(`seed-${tag}@example.com`);
    await m.email.enqueueEmail(m.db, { kind: "delivered", ref: `order:${seed}:${tag}`, orderId: seed });
    const { calls, transport } = recorder(() => ({ ok: true }));
    await m.email.flushEmails({ transport, adminTo: undefined });
    expect(calls.map((c) => c.mail.to)).not.toContain(`seed-${tag}@example.com`);
    expect(await rowOf("delivered", `order:${seed}:${tag}`)).toMatchObject({ status: "skipped" });

    const real = await order(`buyer-${tag}-d@gmail.com`);
    await m.email.enqueueEmail(m.db, { kind: "delivered", ref: `order:${real}:${tag}`, orderId: real });
    await m.email.flushEmails({ transport: null });
    expect(await rowOf("delivered", `order:${real}:${tag}`)).toMatchObject({ status: "skipped", error: expect.stringContaining("RESEND_API_KEY") });
  });

  it("түр алдаа: дахин оролдож амжина; үргэлж алдвал 5 оролдлогын дараа failed; эцсийн алдаа шууд failed", async () => {
    const a = await order(`buyer-${tag}-e@gmail.com`);
    const b = await order(`buyer-${tag}-f@gmail.com`);
    const c = await order(`buyer-${tag}-g@gmail.com`);
    for (const id of [a, b, c]) await m.email.enqueueEmail(m.db, { kind: "shipped", ref: `order:${id}:${tag}`, orderId: id });
    const seen = new Map<string, number>();
    const transport = async (mail: Mail) => {
      const n = (seen.get(mail.to) ?? 0) + 1;
      seen.set(mail.to, n);
      if (mail.to.includes("-e@")) return n < 3 ? { ok: false as const, error: "rate_limit_exceeded", transient: true } : { ok: true as const, id: "re_e" };
      if (mail.to.includes("-f@")) return { ok: false as const, error: "internal_server_error", transient: true };
      return { ok: false as const, error: "validation_error", transient: false };
    };
    for (let i = 0; i < 6; i++) await m.email.flushEmails({ transport });
    expect(await rowOf("shipped", `order:${a}:${tag}`)).toMatchObject({ status: "sent", attempts: 3 });
    expect(await rowOf("shipped", `order:${b}:${tag}`)).toMatchObject({ status: "failed", attempts: 5, error: "internal_server_error" });
    expect(await rowOf("shipped", `order:${c}:${tag}`)).toMatchObject({ status: "failed", attempts: 1, error: "validation_error" });
  });

  it("зэрэг ажиллах гурван илгээгч нэг и-мэйлийг хоёр удаа илгээхгүй", async () => {
    const ids = await Promise.all(Array.from({ length: 6 }, (_, i) => order(`buyer-${tag}-p${i}@gmail.com`)));
    for (const id of ids) await m.email.enqueueEmail(m.db, { kind: "delivered", ref: `order:${id}:${tag}`, orderId: id });
    const { calls, transport } = recorder(() => ({ ok: true }));
    await Promise.all([m.email.flushEmails({ transport, limit: 10 }), m.email.flushEmails({ transport, limit: 10 }), m.email.flushEmails({ transport, limit: 10 })]);
    const mine = calls.filter((c) => c.mail.to.includes("-p") && c.mail.to.includes(tag));
    expect(mine).toHaveLength(6);
    expect(new Set(mine.map((c) => c.mail.to)).size).toBe(6);
  });

  it("унасан (sending) мөрийг 10 минутын дараа дахин авна, шинэхэн бол хөндөхгүй", async () => {
    const stale = await order(`buyer-${tag}-s1@gmail.com`);
    const fresh = await order(`buyer-${tag}-s2@gmail.com`);
    await m.email.enqueueEmail(m.db, { kind: "shipped", ref: `order:${stale}:${tag}`, orderId: stale });
    await m.email.enqueueEmail(m.db, { kind: "shipped", ref: `order:${fresh}:${tag}`, orderId: fresh });
    await m.db.update(m.s.emailLog).set({ status: "sending", claimedAt: sql`now() - interval '11 minutes'` }).where(eq(m.s.emailLog.orderId, stale));
    await m.db.update(m.s.emailLog).set({ status: "sending", claimedAt: sql`now() - interval '1 minute'` }).where(eq(m.s.emailLog.orderId, fresh));
    const { calls, transport } = recorder(() => ({ ok: true }));
    await m.email.flushEmails({ transport });
    const to = calls.map((c) => c.mail.to);
    expect(to).toContain(`buyer-${tag}-s1@gmail.com`);
    expect(to).not.toContain(`buyer-${tag}-s2@gmail.com`);
  });

  it("админы анхааруулга ADMIN_ALERT_EMAIL руу; тохируулаагүй бол skipped", async () => {
    await m.email.enqueueEmail(m.db, { kind: "invoice_failed", ref: `INSUFFICIENT_BALANCE:${tag}` });
    const { calls, transport } = recorder(() => ({ ok: true }));
    await m.email.flushEmails({ transport, adminTo: "admin@gmail.com" });
    const call = calls.find((c) => c.key === `invoice_failed:INSUFFICIENT_BALANCE:${tag}`);
    expect(call?.mail.to).toBe("admin@gmail.com");
    expect(call?.mail.subject).toContain("INSUFFICIENT_BALANCE");

    await m.email.enqueueEmail(m.db, { kind: "invoice_failed", ref: `SERVICE_DISABLED:${tag}` });
    await m.email.flushEmails({ transport, adminTo: undefined });
    expect(await rowOf("invoice_failed", `SERVICE_DISABLED:${tag}`)).toMatchObject({ status: "skipped", error: expect.stringContaining("ADMIN_ALERT_EMAIL") });
  });

  it("админ дахин оролдох: failed мөрийг дахин дараалалд оруулна; төлөгдөөгүй захиалгад баталгаажуулалт илгээхгүй", async () => {
    const id = await order(`buyer-${tag}-r@gmail.com`);
    const ref = `order:${id}:${tag}`;
    await m.email.enqueueEmail(m.db, { kind: "shipped", ref, orderId: id });
    await m.email.flushEmails({ transport: async () => ({ ok: false, error: "validation_error", transient: false }) });
    const failed = await rowOf("shipped", ref);
    expect(failed.status).toBe("failed");
    expect(await m.email.retryEmail(failed.id)).toBe(true);
    expect(await m.email.retryEmail(failed.id)).toBe(false); // аль хэдийн pending
    const { calls, transport } = recorder(() => ({ ok: true }));
    await m.email.flushEmails({ transport });
    expect(calls.some((c) => c.key === `shipped:${ref}`)).toBe(true);

    expect(await m.email.resendConfirmation(id)).toMatchObject({ ok: false }); // paid event алга
    await m.db.insert(m.s.orderEvents).values({ orderId: id, status: "paid" });
    const first = await m.email.resendConfirmation(id);
    const second = await m.email.resendConfirmation(id);
    expect(first.ok && second.ok && first.id !== second.id).toBe(true);
  });
});
