"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { showMockContent } from "@/lib/mock-content";
import { parseProduct } from "@/lib/product-input";
import { isMediaUrl } from "./media-url";
import { saveProduct, type SaveResult } from "./product-save";
import { archiveProduct } from "./products-admin";

// "use server": export бүр гаднаас дуудагдаж болно. Функц бүр requireAdmin() болон zod-оор өөрөө шалгана.

export type SaveActionResult = SaveResult | { ok: false; error: string; field?: string };

export async function saveProductAction(raw: unknown): Promise<SaveActionResult> {
  await requireAdmin("/admin/products");
  const parsed = parseProduct(raw, isMediaUrl);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "Оруулсан мэдээлэл буруу байна.", field: issue?.path.join(".") };
  }
  const result = await saveProduct(parsed.data);
  if (result.ok) updateTag("products");
  return result;
}

export async function setProductStatusAction(raw: { id: number; status: "draft" | "active" | "archived" }): Promise<{ ok: true; version: string } | { ok: false; error: string }> {
  await requireAdmin("/admin/products");
  const input = z.object({ id: z.int().positive(), status: z.enum(["draft", "active", "archived"]) }).safeParse(raw);
  if (!input.success) return { ok: false, error: "Оруулсан мэдээлэл буруу байна." };
  const result = await archiveProduct(input.data.id, input.data.status);
  if (result.ok) updateTag("products");
  return result;
}

// Mock: жинхэнэ AI биш, нэр болон онцлогоос загвар бичвэр угсарна. Production-д нуугдана.
export async function draftDescriptionAction(raw: { name: string; categoryName: string; highlights: string[] }): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  await requireAdmin("/admin/products");
  if (!showMockContent) return { ok: false, error: "Энэ боломж идэвхгүй байна." };
  const input = z.object({ name: z.string().trim().min(2).max(120), categoryName: z.string().trim().max(80), highlights: z.array(z.string().trim().max(200)).max(8) }).safeParse(raw);
  if (!input.success) return { ok: false, error: "Эхлээд барааны нэрээ бичнэ үү." };
  const { name, categoryName, highlights } = input.data;
  const points = highlights.filter(Boolean);
  const text = [
    `${name}${categoryName ? ` — ${categoryName.toLowerCase()} ангиллын` : ""} бүтээгдэхүүн. Өдөр тутмын хэрэглээнд зориулж нямбай боловсруулсан.`,
    points.length ? `Онцлог: ${points.join("; ")}.` : "",
    "(Туршилтын загвар бичвэр. Нийтлэхийн өмнө өөрөө засна уу.)",
  ]
    .filter(Boolean)
    .join(" ");
  return { ok: true, text };
}
