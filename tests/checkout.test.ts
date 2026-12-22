import { describe, expect, it } from "vitest";
import { checkoutSchema, orderTotals } from "@/lib/checkout";

const valid = { name: "Бат", phone: "99112233", district: "Сүхбаатар", khoroo: "1", detail: "5-р байр 12 тоот", shippingMethod: "standard", receipt: "citizen" };

describe("checkout", () => {
  it("хүргэлт ба НӨАТ", () => {
    expect(orderTotals(145_000, "standard", true)).toEqual({ subtotalMnt: 145_000, shippingMnt: 6_000, totalMnt: 151_000, taxMnt: 13_727 });
    // НӨАТ төлөгч биш (default): татвар 0
    expect(orderTotals(145_000, "standard", false).taxMnt).toBe(0);
    expect(orderTotals(145_000, "standard").taxMnt).toBe(0);
    expect(orderTotals(300_000, "standard").shippingMnt).toBe(0);
    expect(orderTotals(300_000, "express").shippingMnt).toBe(12_000);
  });

  it("хаяг, утас, eBarimt-ыг шалгана", () => {
    expect(checkoutSchema.safeParse(valid).success).toBe(true);
    for (const bad of [{ phone: "9911223" }, { phone: "+97699112233" }, { district: "Дархан" }, { detail: " " }, { khoroo: "abc" }, { consumerNo: "123" }, { shippingMethod: "free" }]) {
      expect(checkoutSchema.safeParse({ ...valid, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
    expect(checkoutSchema.safeParse({ ...valid, receipt: "organization" }).error?.issues[0].path).toEqual(["customerRegNo"]);
    expect(checkoutSchema.safeParse({ ...valid, receipt: "organization", customerRegNo: "1234567" }).success).toBe(true);
  });
});
