import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, type OrderStatus } from "@/db/schema";
import { canRefund, checkRefundAmount, FULFILLMENT, nextFulfillment, ORDER_TABS, refundLeft, refundStatus, stageOf } from "@/lib/order-state";

describe("биелэлтийн дараагийн алхам", () => {
  it("paid → processing → shipped → delivered, зөвхөн нэг алхам урагш", () => {
    expect(nextFulfillment("paid", [])).toBe("processing");
    expect(nextFulfillment("processing", [])).toBe("shipped");
    expect(nextFulfillment("shipped", [])).toBe("delivered");
    expect(nextFulfillment("delivered", [])).toBeNull();
  });

  it("pending, cancelled, refunded төлвөөс админ шилжүүлж болохгүй (paid-ийг зөвхөн төлбөр тавина)", () => {
    for (const status of ["pending", "cancelled", "refunded"] as const) expect(nextFulfillment(status, ["paid", "processing", "shipped", "delivered"])).toBeNull();
  });

  it("partially_refunded: шатыг түүхээс гаргаж, ухрахгүй", () => {
    expect(stageOf("partially_refunded", ["pending", "paid"])).toBe("paid");
    expect(nextFulfillment("partially_refunded", ["pending", "paid", "processing", "partially_refunded"])).toBe("shipped");
    expect(nextFulfillment("partially_refunded", ["paid", "processing", "shipped", "delivered", "partially_refunded"])).toBeNull();
    // түүх хоосон бол хамгийн эхний шат
    expect(nextFulfillment("partially_refunded", [])).toBe("processing");
  });

  it("төлөв бүрээс хамгийн ихдээ нэг шат урагш гарна", () => {
    for (const status of ORDER_STATUSES) {
      const next = nextFulfillment(status as OrderStatus, ["paid", "processing", "shipped"]);
      if (next) expect(FULFILLMENT.indexOf(next)).toBe(FULFILLMENT.indexOf(stageOf(status as OrderStatus, ["paid", "processing", "shipped"])!) + 1);
    }
  });
});

describe("буцаалт", () => {
  it("төлөгдсөн захиалгад л буцаана; хожуу төлсөн цуцлагдсан захиалга зөвхөн paid_needs_refund-тэй үед", () => {
    for (const status of ["paid", "processing", "shipped", "delivered", "partially_refunded"] as const) expect(canRefund(status)).toBe(true);
    for (const status of ["pending", "refunded", "cancelled"] as const) expect(canRefund(status)).toBe(false);
    expect(canRefund("cancelled", "paid_needs_refund")).toBe(true);
    expect(canRefund("cancelled", "paid")).toBe(false);
    expect(canRefund("pending", "paid_needs_refund")).toBe(false);
  });

  it("дүн үлдэгдлээс хэтрэхгүй, бүхэл тоо, 0-ээс их", () => {
    const order = { status: "paid", totalMnt: 100_000, refundedMnt: 30_000 } as const;
    expect(checkRefundAmount(order, 70_000)).toBeNull();
    expect(checkRefundAmount(order, 70_001)).toMatch(/үлдэгдэл/);
    for (const bad of [0, -5, 1.5, Number.NaN]) expect(checkRefundAmount(order, bad)).not.toBeNull();
    expect(checkRefundAmount({ ...order, refundedMnt: 100_000 }, 1)).toMatch(/бүтнээр/);
  });

  it("цуцлагдсан захиалгыг бүтнээр нь л буцаана", () => {
    const order = { status: "cancelled", totalMnt: 50_000, refundedMnt: 0 } as const;
    expect(checkRefundAmount(order, 49_999)).not.toBeNull();
    expect(checkRefundAmount(order, 50_000)).toBeNull();
  });

  it("төлөв: үлдэгдэл 0 болмогц refunded", () => {
    expect(refundLeft({ totalMnt: 10, refundedMnt: 4 })).toBe(6);
    expect(refundStatus(10, 4)).toBe("partially_refunded");
    expect(refundStatus(10, 10)).toBe("refunded");
  });
});

describe("захиалгын tab", () => {
  it("төлөв бүр хамгийн ихдээ нэг tab-д, key давхцахгүй", () => {
    expect(new Set(ORDER_TABS.map((t) => t.key)).size).toBe(ORDER_TABS.length);
    for (const status of ORDER_STATUSES) expect(ORDER_TABS.filter((t) => (t.statuses as readonly string[] | null)?.includes(status)).length).toBe(1);
  });
});
