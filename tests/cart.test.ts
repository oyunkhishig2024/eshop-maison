import { describe, expect, it } from "vitest";
import { cartDetails, lineKey, standardShippingMnt, variantOf } from "@/lib/cart";
import type { Product } from "@/lib/catalog";

const sweater = {
  slug: "sweater",
  variants: [
    { id: 1, sku: "S-OAT-M", color: "Овъёос", size: "M", priceMnt: 345_000, stock: 4 },
    { id: 2, sku: "S-CHA-M", color: "Нүүрс", size: "M", priceMnt: 360_000, stock: 1 },
  ],
} as Product;
const mug = { slug: "mug", variants: [{ id: 3, sku: "MUG", priceMnt: 145_000, stock: 9 }] } as unknown as Product;

describe("cart", () => {
  it("хувилбарыг яг таарсан өнгө, размераар олно", () => {
    expect(variantOf(sweater, { color: "Нүүрс", size: "M" })?.sku).toBe("S-CHA-M");
    expect(variantOf(sweater, { color: "Нүүрс", size: "L" })).toBeUndefined();
    expect(variantOf(mug, {})?.sku).toBe("MUG");
  });

  it("мөр бүрийг өөрийн хувилбарын үнээр тооцож, олдохгүй мөрийг орхино", () => {
    const { lines, subtotalMnt, count } = cartDetails(
      [
        { slug: "sweater", color: "Нүүрс", size: "M", qty: 2 },
        { slug: "mug", qty: 1 },
        { slug: "sweater", color: "Нүүрс", size: "XL", qty: 5 },
        { slug: "deleted", qty: 1 },
      ],
      [sweater, mug],
    );
    expect(lines.map((l) => l.lineTotalMnt)).toEqual([720_000, 145_000]);
    expect(subtotalMnt).toBe(865_000);
    expect(count).toBe(3);
  });

  it("мөрийн түлхүүр өнгө, размерыг ялгана", () => {
    expect(lineKey({ slug: "a", color: "x" })).not.toBe(lineKey({ slug: "a", size: "x" }));
  });

  it("300,000₮-өөс стандарт хүргэлт үнэгүй", () => {
    expect(standardShippingMnt(299_999)).toBe(6_000);
    expect(standardShippingMnt(300_000)).toBe(0);
  });
});
