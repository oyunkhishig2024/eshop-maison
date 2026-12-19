import { describe, expect, it } from "vitest";
import { profileInput, reviewerName, reviewInput } from "@/lib/reviews";

describe("reviewerName", () => {
  it("нэр + овгийн эхний үсэг", () => {
    expect(reviewerName("Hannah Wells")).toBe("Hannah W.");
    expect(reviewerName("Бат-Эрдэнэ Батаа")).toBe("Бат-Эрдэнэ Б.");
    expect(reviewerName("  mary   jane  watson ")).toBe("mary W.");
    expect(reviewerName("өлзий")).toBe("өлзий");
  });
  it("овгийн эхний үсгийг том болгоно; хоосон бол ерөнхий нэр", () => {
    expect(reviewerName("Бат өлзий")).toBe("Бат Ө.");
    expect(reviewerName("   ")).toBe("Худалдан авагч");
  });
  it("бүтэн нэрийг ил гаргахгүй (урт нэр тайрагдана)", () => {
    expect(reviewerName("A".repeat(100) + " Bat").length).toBeLessThanOrEqual(33);
    expect(reviewerName("Hannah Wells")).not.toContain("Wells");
  });
});

describe("reviewInput", () => {
  const ok = { productId: 3, rating: 5, title: "Гайхалтай", body: "Маш сайн чанартай, баярлалаа." };
  it("зөв сэтгэгдлийг хүлээн авч, хоосон зайг тайрна", () => {
    const r = reviewInput.safeParse({ ...ok, title: "  Гайхалтай  " });
    expect(r.success && r.data.title).toBe("Гайхалтай");
  });
  it("од 1–5 бүхэл тоо, гарчиг, текстийн хязгаар", () => {
    for (const rating of [0, 6, 4.5, "5", null]) expect(reviewInput.safeParse({ ...ok, rating }).success, String(rating)).toBe(false);
    expect(reviewInput.safeParse({ ...ok, title: "" }).success).toBe(false);
    expect(reviewInput.safeParse({ ...ok, body: "богино" }).success).toBe(false);
    expect(reviewInput.safeParse({ ...ok, body: "я".repeat(2001) }).success).toBe(false);
    expect(reviewInput.safeParse({ ...ok, productId: -1 }).success).toBe(false);
  });
});

describe("profileInput", () => {
  it("нэр 2–80 тэмдэгт", () => {
    expect(profileInput.safeParse({ name: "Бат" }).success).toBe(true);
    expect(profileInput.safeParse({ name: " a " }).success).toBe(false);
    expect(profileInput.safeParse({ name: "я".repeat(81) }).success).toBe(false);
  });
});
