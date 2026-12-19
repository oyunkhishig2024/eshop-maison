import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";

export type StockResult = { ok: true; stock: number } | { ok: false; error: string; current?: number };

/**
 * Нөөцийг "өмнө нь N байсан" гэсэн нөхцөлтэй шинэчилнэ. Хэн нэгэн яг одоо худалдан авсан (hold авсан) бол
 * хуучин утгаар дарж бичихгүй, одоогийн утгыг буцаана.
 */
export async function setStock(variantId: number, expected: number, next: number): Promise<StockResult> {
  const [row] = await db
    .update(s.productVariants)
    .set({ stock: next })
    .where(and(eq(s.productVariants.id, variantId), eq(s.productVariants.stock, expected)))
    .returning({ stock: s.productVariants.stock });
  if (row) return { ok: true, stock: row.stock };
  const [current] = await db.select({ stock: s.productVariants.stock }).from(s.productVariants).where(eq(s.productVariants.id, variantId));
  if (!current) return { ok: false, error: "Хувилбар олдсонгүй." };
  return { ok: false, error: `Нөөц өөрчлөгдсөн байна (одоо ${current.stock}). Дахин шалгана уу.`, current: current.stock };
}
