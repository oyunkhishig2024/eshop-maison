// Neon-ий `test` branch дээр. DATABASE_URL_TEST байхгүй бол (CI) алгасна. Өөрийн үүсгэсэн мөрийг л устгана.
import { existsSync } from "node:fs";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (existsSync(".env")) process.loadEnvFile(".env");
const testUrl = process.env.DATABASE_URL_TEST;
const host = (url?: string) => url && new URL(url).hostname;
if (testUrl && [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].some((u) => host(u) === host(testUrl))) {
  throw new Error("DATABASE_URL_TEST нь хөгжүүлэлтийн DB-тэй ижил байна: тест ажиллуулахгүй.");
}

describe.skipIf(!testUrl)("stylist-ийн өдрийн эрх", () => {
  type Modules = { db: typeof import("@/db").db; s: typeof import("@/db/schema"); credits: typeof import("@/server/stylist-credits") };
  let m: Modules;
  const run = Date.now();
  const visitors: string[] = [];
  const visitor = (name: string) => {
    const id = `t-${run}-${name}`;
    visitors.push(id);
    return id;
  };

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: testUrl, VERIFY_MN_MODE: "mock" });
    m = { db: (await import("@/db")).db, s: await import("@/db/schema"), credits: await import("@/server/stylist-credits") };
  });

  afterAll(async () => {
    if (m && visitors.length) await m.db.delete(m.s.aiUsage).where(inArray(m.s.aiUsage.visitorId, visitors));
  });

  it("зэрэгцээ 10 хүсэлтээс яг 3 нь эрх авна", async () => {
    const id = visitor("parallel");
    const results = await Promise.all(Array.from({ length: 10 }, () => m.credits.takeCredit(id)));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(await m.credits.creditsLeft(id)).toBe(0);
  });

  it("үлдэгдэл 2, 1, 0 гэж буурч, дараа нь татгалзана", async () => {
    const id = visitor("count");
    const lefts = [];
    for (let i = 0; i < 4; i++) {
      const r = await m.credits.takeCredit(id);
      lefts.push(r.ok ? r.left : null);
    }
    expect(lefts).toEqual([2, 1, 0, null]);
  });

  it("буцаасан эрхийг дахин ашиглаж болно; тэгээс доош орохгүй", async () => {
    const id = visitor("refund");
    const first = await m.credits.takeCredit(id);
    if (!first.ok) throw new Error("эрх авч чадсангүй");
    await m.credits.giveBackCredit(id, first.day);
    expect(await m.credits.creditsLeft(id)).toBe(3);
    await m.credits.giveBackCredit(id, first.day);
    expect(await m.credits.creditsLeft(id)).toBe(3);
  });

  it("visitor бүрийн эрх тусдаа", async () => {
    const a = visitor("a");
    const b = visitor("b");
    for (let i = 0; i < 3; i++) await m.credits.takeCredit(a);
    expect((await m.credits.takeCredit(a)).ok).toBe(false);
    expect((await m.credits.takeCredit(b)).ok).toBe(true);
  });
});
