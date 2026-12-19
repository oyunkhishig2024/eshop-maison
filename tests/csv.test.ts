import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";

describe("CSV", () => {
  it("таслал, хашилт, мөр таслалтыг эшэлнэ", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(" x ")).toBe('" x "');
    expect(csvCell("plain")).toBe("plain");
  });

  it("null, тоо", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(120_000)).toBe("120000");
    expect(csvCell(-5000)).toBe("-5000");
    expect(csvCell(Number.NaN)).toBe("");
  });

  it("Excel томьёо болох эхлэлийг (=, +, -, @) хаалттай болгоно", () => {
    for (const evil of ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)", "\tcmd"]) {
      const cell = csvCell(evil);
      expect(cell.replace(/^"/, "").startsWith("'")).toBe(true);
    }
  });

  it("UTF-8 BOM, CRLF, кирилл хэвээр", () => {
    const out = toCsv(["order", "customer"], [["ORD-1", "Бат-Эрдэнэ"]]);
    expect(out.startsWith("\uFEFF")).toBe(true);
    expect(out).toBe("\uFEFForder,customer\r\nORD-1,Бат-Эрдэнэ\r\n");
  });
});
