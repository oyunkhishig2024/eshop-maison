import { beforeEach, describe, expect, it, vi } from "vitest";
import { chatRequest } from "@/lib/stylist";
import type { Catalog } from "@/lib/catalog";

const user = (content: string) => ({ role: "user" as const, content });

describe("chatRequest", () => {
  const ok = { messages: [user("сайн уу")], eventId: "abc12345" };

  it("зөв хүсэлтийг хүлээн авна", () => {
    expect(chatRequest.safeParse(ok).success).toBe(true);
  });

  it("хоосон жагсаалтад алдаа өгнө (шиддэггүй)", () => {
    expect(chatRequest.safeParse({ ...ok, messages: [] }).success).toBe(false);
  });

  it("сүүлийн мессеж хэрэглэгчийнх байх ёстой", () => {
    expect(chatRequest.safeParse({ ...ok, messages: [user("a"), { role: "assistant", content: "b" }] }).success).toBe(false);
    expect(chatRequest.safeParse({ ...ok, messages: [{ role: "assistant", content: "b" }, user("a")] }).success).toBe(true);
  });

  it("20 мессеж, мессеж тус бүр 2000 тэмдэгтээс хэтрэхгүй; system role татгалзана", () => {
    expect(chatRequest.safeParse({ ...ok, messages: Array.from({ length: 20 }, () => user("а")) }).success).toBe(true);
    expect(chatRequest.safeParse({ ...ok, messages: Array.from({ length: 21 }, () => user("а")) }).success).toBe(false);
    expect(chatRequest.safeParse({ ...ok, messages: [user("а".repeat(2000))] }).success).toBe(true);
    expect(chatRequest.safeParse({ ...ok, messages: [user("а".repeat(2001))] }).success).toBe(false);
    expect(chatRequest.safeParse({ ...ok, messages: [{ role: "system", content: "x" }] }).success).toBe(false);
  });

  it("хоосон зайтай мессеж, eventId-гүй хүсэлтийг татгалзана", () => {
    expect(chatRequest.safeParse({ ...ok, messages: [user("   ")] }).success).toBe(false);
    expect(chatRequest.safeParse({ messages: ok.messages }).success).toBe(false);
  });
});

describe("identifyVisitor (live)", () => {
  const getEvent = vi.fn();
  const base = { source: "device", identification: { visitor_id: "VISITOR1" }, replayed: false, bot: "not_detected", timestamp: Date.now() };
  let identifyVisitor: typeof import("@/server/stylist-visitor").identifyVisitor;

  beforeEach(async () => {
    vi.resetModules();
    getEvent.mockReset();
    vi.doMock("@/lib/env", () => ({ env: { STYLIST_MODE: "live" } }));
    vi.doMock("@/server/fingerprint", () => ({ fingerprintServer: () => ({ getEvent }) }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    ({ identifyVisitor } = await import("@/server/stylist-visitor"));
  });

  it("зөв event-ээс visitor id-г өгнө", async () => {
    getEvent.mockResolvedValue(base);
    expect(await identifyVisitor("e1")).toEqual({ ok: true, visitorId: "VISITOR1" });
  });

  it("Bot Detection-гүй төлөвлөгөөнд bot талбар байхгүй бол хаахгүй", async () => {
    getEvent.mockResolvedValue({ ...base, bot: undefined });
    expect((await identifyVisitor("e1")).ok).toBe(true);
  });

  it.each([
    ["bad bot", { bot: "bad" }],
    ["good bot", { bot: "good" }],
    ["replay", { replayed: true }],
    ["хуучирсан event", { timestamp: Date.now() - 3 * 60_000 }],
    ["timestamp тоо биш", { timestamp: "2026-12-20T14:39:11.150Z" }],
    ["visitor id-гүй", { identification: undefined }],
    ["edge event", { source: "edge" }],
  ])("%s: татгалзана (403)", async (_name, patch) => {
    getEvent.mockResolvedValue({ ...base, ...patch });
    expect(await identifyVisitor("e1")).toMatchObject({ ok: false, status: 403 });
  });

  it("олдохгүй event 403, Fingerprint-ийн алдаа 503 (fail closed)", async () => {
    getEvent.mockRejectedValueOnce(Object.assign(new Error("nf"), { statusCode: 404 }));
    expect(await identifyVisitor("nope")).toMatchObject({ ok: false, status: 403 });
    getEvent.mockRejectedValueOnce(Object.assign(new Error("down"), { statusCode: 500 }));
    expect(await identifyVisitor("e1")).toMatchObject({ ok: false, status: 503 });
    getEvent.mockRejectedValueOnce(new Error("network"));
    expect(await identifyVisitor("e1")).toMatchObject({ ok: false, status: 503 });
  });
});

describe("identifyVisitor (mock)", () => {
  it("mock горимд санамсаргүй дугаарыг зөвшөөрч, live горимд хэзээ ч Fingerprint-гүй давуулахгүй", async () => {
    vi.resetModules();
    vi.doMock("@/lib/env", () => ({ env: { STYLIST_MODE: "mock" } }));
    vi.doMock("@/server/fingerprint", () => ({ fingerprintServer: () => null }));
    const mock = await import("@/server/stylist-visitor");
    expect(await mock.identifyVisitor("abcdefgh12345678")).toEqual({ ok: true, visitorId: "mock:abcdefgh12345678" });
    expect(await mock.identifyVisitor("../x")).toMatchObject({ ok: false, status: 400 });

    vi.resetModules();
    vi.doMock("@/lib/env", () => ({ env: { STYLIST_MODE: "live" } }));
    const live = await import("@/server/stylist-visitor");
    expect(await live.identifyVisitor("abcdefgh12345678")).toMatchObject({ ok: false, status: 503 });
  });
});

describe("stylistInstructions", () => {
  const product = (over: object) => ({ slug: "a", name: "Аяга", categoryName: "Керамик", priceMnt: 145000, stock: 20, rating: 4.7, reviewCount: 6, description: "Гар хийцийн.", highlights: ["Угаагч машинд ордог"], variants: [], soldOutSizes: [], ...over });
  const catalog = { categories: [], products: [product({}), product({ slug: "b", name: "Цамц", sizes: ["S", "M"], soldOutSizes: ["S"], stock: 0 })] } as unknown as Catalog;
  const order = { id: 1001, number: "ORD-1001", status: "Хүргэгдсэн", date: "2026.12.18", totalMnt: 145000, items: [{ name: "Аяга", qty: 2 }], shippingMethod: "стандарт", carrier: null, trackingNumber: null };

  it("каталог, захиалгын төлөвийг оруулна", async () => {
    const { stylistInstructions } = await import("@/server/stylist-prompt");
    const guest = stylistInstructions(catalog, null);
    expect(guest).toContain("a | Аяга | Керамик | 145,000₮-аас");
    expect(guest).toContain("b | Цамц");
    expect(guest).toContain("дууссан: S");
    expect(guest).toContain("хэрэглэгч нэвтрээгүй");
    expect(stylistInstructions(catalog, [])).toContain("захиалга байхгүй");
    const signedIn = stylistInstructions(catalog, [order]);
    expect(signedIn).toContain("ORD-1001 | 2026.12.18 | Хүргэгдсэн | 145,000₮ | стандарт хүргэлт | Аяга ×2");
  });
});
