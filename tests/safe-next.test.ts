import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";

describe("safeNext", () => {
  it.each(["/account", "/account/orders/1001", "/products?sort=price&page=2", "/checkout#top"])("сайт доторх %s", (path) => {
    expect(safeNext(path)).toBe(path);
  });

  it.each([null, "", "account", "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/..//evil.example", "javascript:alert(1)"])(
    "гадагш гарах %j-г татгалзана",
    (value) => {
      expect(safeNext(value)).toBeNull();
    },
  );
});
