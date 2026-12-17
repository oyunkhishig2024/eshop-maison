import { describe, expect, it } from "vitest";
import { formatDate, formatMnt } from "@/lib/utils";

describe("format", () => {
  it("төгрөг", () => expect(formatMnt(1_190_000)).toBe("1,190,000₮"));
  it("int4-ээс том дүн", () => expect(formatMnt(BigInt("3000000000"))).toBe("3,000,000,000₮"));
  it("огноо Улаанбаатарын цагаар", () => expect(formatDate("2026-12-16T17:30:00Z")).toBe("2026.12.17"));
});
