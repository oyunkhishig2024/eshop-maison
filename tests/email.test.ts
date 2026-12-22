import { describe, expect, it, vi } from "vitest";
import { isReservedAddress } from "@/lib/email-rules";
import { MAX_RECEIPT_ITEMS, receiptItems, receiptName, SAFE_ID, ubDate } from "@/lib/email-templates";
import { VerifyError, type VerifyClient } from "@/lib/verifymn/client";

vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/verifymn", () => ({ isMockPayments: true, verifyClient: () => ({}) }));

describe("isReservedAddress", () => {
  it.each(["a@example.com", "b@EXAMPLE.org", "c@mail.example.net", "d@shop.test", "e@x.invalid", "f@localhost", "g@app.localhost"])("%s: туршилтын хаяг", (email) => {
    expect(isReservedAddress(email)).toBe(true);
  });
  it.each(["a@gmail.com", "b@company.mn", "c@notexample.com", "d@example.com.mn", "e@testing.mn"])("%s: бодит хаяг", (email) => {
    expect(isReservedAddress(email)).toBe(false);
  });
});

describe("receiptName", () => {
  it("сонголтыг залгаж, 40 тэмдэгтэд тайрна", () => {
    expect(receiptName("Меринос ноосон цамц", "Oat · M")).toBe("Меринос ноосон цамц · Oat · M");
    const long = receiptName("Маш урт нэртэй гоёмсог эдлэл ".repeat(4));
    expect([...long].length).toBeLessThanOrEqual(40);
    expect(long.endsWith("…")).toBe(true);
  });
  it("холбоосыг арилгана, хоосон бол нөхнө", () => {
    expect(receiptName("Аяга https://evil.example/x нэмэлт")).not.toMatch(/https?:|evil/);
    expect(receiptName("www.spam.mn")).toBe("Бараа");
  });
});

describe("receiptItems", () => {
  const item = (n: number) => ({ name: `Бараа ${n}`, options: null, qty: 2, unitPriceMnt: 1000 * n });
  const total = (lines: { qty: number; unitPrice: number }[]) => lines.reduce((n, l) => n + l.qty * l.unitPrice, 0);

  it("хүргэлтийг мөр болгож нэмнэ; үнэгүй хүргэлтэд мөр нэмэхгүй", () => {
    expect(receiptItems([item(1)], 6000)).toEqual([{ name: "Бараа 1", qty: 2, unitPrice: 1000 }, { name: "Хүргэлт", qty: 1, unitPrice: 6000 }]);
    expect(receiptItems([item(1)], 0)).toHaveLength(1);
  });
  it("20-иос олон мөрийг нэгтгэнэ ч нийлбэр өөрчлөгдөхгүй", () => {
    const items = Array.from({ length: 25 }, (_, i) => item(i + 1));
    const lines = receiptItems(items, 12000);
    expect(lines).toHaveLength(MAX_RECEIPT_ITEMS);
    expect(lines.at(-1)?.name).toBe("Бусад 7 мөр");
    expect(total(lines)).toBe(total(items.map((i) => ({ qty: i.qty, unitPrice: i.unitPriceMnt }))) + 12000);
  });
});

describe("загварын өгөгдлийн дүрэм", () => {
  it("ubDate: YYYY-MM-DD, Улаанбаатарын цагаар (UTC+8)", () => {
    expect(ubDate(new Date("2026-12-20T17:00:00Z"))).toBe("2026-12-21");
    expect(ubDate(new Date("2026-12-20T15:59:00Z"))).toBe("2026-12-20");
  });
  it("захиалгын дугаар (ORD-<id>) 16 тэмдэгтэд багтана", () => {
    expect(SAFE_ID.test("ORD-123456789012")).toBe(true);
    expect(SAFE_ID.test("ORD-1234567890123")).toBe(false);
    expect(SAFE_ID.test("RF-12")).toBe(true);
    expect(SAFE_ID.test("ORD 12")).toBe(false);
  });
});

describe("verifyTransport", () => {
  const sendEmail = vi.fn();
  const client = () => ({ sendEmail }) as unknown as VerifyClient;
  const mail = { to: "buyer@gmail.com", type: "order.shipped", data: { orderId: "ORD-1", amount: 1000 } } as const;

  it("mock горимд null: илгээхгүй", async () => {
    const { verifyTransport } = await import("@/server/email");
    expect(verifyTransport(client, true)).toBeNull();
  });

  it("body нь {to, type, data}, key-д зөвхөн аюулгүй тэмдэгт, хариуны requestId-г буцаана", async () => {
    const { verifyTransport } = await import("@/server/email");
    sendEmail.mockResolvedValueOnce({ requestId: "req-1", status: "QUEUED" });
    const result = await verifyTransport(client, false)!(mail, "confirmation:order:12:r1");
    expect(result).toEqual({ ok: true, id: "req-1" });
    const [body, key] = sendEmail.mock.calls.at(-1)!;
    expect(JSON.parse(body)).toEqual({ to: "buyer@gmail.com", type: "order.shipped", data: { orderId: "ORD-1", amount: 1000 } });
    expect(key).toBe("confirmation-order-12-r1");
  });

  it("түр алдаа (5xx, сүлжээ, 429) дахин оролдоно; 402, 403 BRAND_PENDING, 400 эцсийн алдаа", async () => {
    const { verifyTransport } = await import("@/server/email");
    const run = async (e: unknown) => {
      sendEmail.mockRejectedValueOnce(e);
      return verifyTransport(client, false)!(mail, "k");
    };
    expect(await run(new VerifyError(503, "UNAVAILABLE"))).toMatchObject({ ok: false, transient: true });
    expect(await run(new VerifyError(0, "NETWORK"))).toMatchObject({ ok: false, transient: true });
    expect(await run(new VerifyError(429, "RATE_LIMITED"))).toMatchObject({ ok: false, transient: true });
    expect(await run(new VerifyError(409, "IDEMPOTENCY_IN_PROGRESS"))).toMatchObject({ ok: false, transient: true });
    expect(await run(new VerifyError(402, "INSUFFICIENT_BALANCE"))).toEqual({ ok: false, error: "402 INSUFFICIENT_BALANCE", transient: false });
    expect(await run(new VerifyError(403, "BRAND_PENDING"))).toMatchObject({ ok: false, transient: false });
    expect(await run(new VerifyError(400, "VALIDATION_FAILED"))).toMatchObject({ ok: false, transient: false });
    expect(await run(new Error("boom"))).toMatchObject({ ok: false, transient: true });
  });
});
