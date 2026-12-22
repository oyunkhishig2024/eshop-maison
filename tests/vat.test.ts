import { describe, expect, it } from "vitest";
import { vatIncluded } from "@/lib/vat";

describe("vatIncluded", () => {
  it("төлөгч бол нийт дүнгийн 1/11, биш бол 0", () => {
    expect(vatIncluded(151_000, true)).toBe(13_727);
    expect(vatIncluded(151_000, false)).toBe(0);
  });

  it("default нь НӨАТ төлөгч биш", () => {
    expect(vatIncluded(151_000)).toBe(0);
  });
});
