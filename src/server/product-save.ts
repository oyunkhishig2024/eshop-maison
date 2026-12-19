import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { isUniqueViolation } from "./pg-errors";

// Бүтээгдэхүүнийг нэг transaction-оор хадгална. Нөөц зөвхөн админ өөрчилсөн үед, "өмнө нь N байсан" нөхцөлтэй шинэчлэгдэнэ:
// хэн нэгэн яг одоо худалдан авсан (hold авсан) бол хуучин утгаар дарж бичихгүй.

export type SaveInput = {
  id?: number;
  version?: string;
  name: string;
  slug: string;
  description: string;
  highlights: string[];
  categoryId: number;
  brand: string;
  tags: string[];
  specs: [string, string][];
  colors: s.Color[];
  status: s.ProductStatus;
  seoTitle: string | null;
  seoDescription: string | null;
  media: { type: "image" | "video"; url: string; alt: string }[];
  variants: { id?: number; sku: string; color: string | null; size: string | null; priceMnt: number; compareAtMnt: number | null; stock: number; expectedStock?: number | null; lowStockThreshold: number }[];
};
export type SaveResult = { ok: true; id: number; version: string; stockChanged: boolean; variants: { id: number; sku: string; stock: number }[] } | { ok: false; error: string };

class Refusal extends Error {}

export async function saveProduct(input: SaveInput): Promise<SaveResult> {
  try {
    return await db.transaction(async (tx) => {
      const [category] = await tx.select({ id: s.categories.id }).from(s.categories).where(eq(s.categories.id, input.categoryId));
      if (!category) throw new Refusal("Ангилал олдсонгүй.");

      const base = {
        slug: input.slug,
        name: input.name,
        description: input.description,
        highlights: input.highlights,
        categoryId: input.categoryId,
        brand: input.brand,
        tags: input.tags,
        specs: input.specs,
        colors: input.colors,
        status: input.status,
        seoTitle: input.seoTitle,
        seoDescription: input.seoDescription,
        updatedAt: new Date(),
      };

      let productId: number;
      let version: Date;
      if (input.id === undefined) {
        const [created] = await tx.insert(s.products).values(base).returning({ id: s.products.id, updatedAt: s.products.updatedAt });
        productId = created.id;
        version = created.updatedAt;
      } else {
        const [current] = await tx.select({ id: s.products.id, updatedAt: s.products.updatedAt }).from(s.products).where(eq(s.products.id, input.id)).for("update");
        if (!current) throw new Refusal("Бараа олдсонгүй.");
        if (input.version !== current.updatedAt.toISOString()) throw new Refusal("Энэ барааг өөр хүн хадгалсан байна. Хуудсаа дахин ачаалж, өөрчлөлтөө дахин хийнэ үү.");
        const [updated] = await tx.update(s.products).set(base).where(eq(s.products.id, current.id)).returning({ id: s.products.id, updatedAt: s.products.updatedAt });
        productId = updated.id;
        version = updated.updatedAt;
      }

      // Зураг, видео: дараалал нь position.
      await tx.delete(s.productMedia).where(eq(s.productMedia.productId, productId));
      if (input.media.length) await tx.insert(s.productMedia).values(input.media.map((m, position) => ({ productId, type: m.type, url: m.url, alt: m.alt, position })));

      const stockChanged = await saveVariants(tx, productId, input.variants);
      const saved = await tx.select({ id: s.productVariants.id, sku: s.productVariants.sku, stock: s.productVariants.stock }).from(s.productVariants).where(eq(s.productVariants.productId, productId)).orderBy(asc(s.productVariants.position));
      return { ok: true as const, id: productId, version: version.toISOString(), stockChanged, variants: saved };
    });
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, error: e.message };
    if (isUniqueViolation(e)) {
      const constraint = (e as { constraint?: string; cause?: { constraint?: string } }).constraint ?? (e as { cause?: { constraint?: string } }).cause?.constraint ?? "";
      if (constraint.includes("slug")) return { ok: false, error: "Энэ slug өөр бараанд ашиглагдаж байна." };
      if (constraint.includes("sku")) return { ok: false, error: "Энэ SKU өөр хувилбарт ашиглагдаж байна." };
      return { ok: false, error: "Давхардсан утга байна (SKU эсвэл slug)." };
    }
    throw e;
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function saveVariants(tx: Tx, productId: number, input: SaveInput["variants"]) {
  const existing = await tx.select().from(s.productVariants).where(eq(s.productVariants.productId, productId)).orderBy(asc(s.productVariants.id)).for("update");
  const byId = new Map(existing.map((v) => [v.id, v]));
  const kept = new Set<number>();
  for (const v of input) {
    if (v.id === undefined) continue;
    if (!byId.has(v.id)) throw new Refusal("Хувилбар энэ барааных биш байна.");
    if (kept.has(v.id)) throw new Refusal("Хувилбар давхардсан байна.");
    kept.add(v.id);
  }

  // Захиалгад орсон хувилбарыг устгахгүй: нөөцийг 0 болгож, төлөвийг нь архивлана.
  const removed = existing.filter((v) => !kept.has(v.id));
  if (removed.length) {
    const used = await tx.select({ variantId: s.orderItems.variantId }).from(s.orderItems).where(inArray(s.orderItems.variantId, removed.map((v) => v.id)));
    if (used.length) {
      const sku = removed.find((v) => used.some((u) => u.variantId === v.id))!.sku;
      throw new Refusal(`«${sku}» хувилбар захиалгад орсон тул устгах боломжгүй. Нөөцийг нь 0 болгоно уу.`);
    }
    await tx.delete(s.productVariants).where(inArray(s.productVariants.id, removed.map((v) => v.id)));
  }

  // SKU, өнгө/хэмжээний unique нь мөр мөрөөр шалгагддаг тул хоёр хувилбарын утгыг солих үед түр зөрчигдөхгүйн тулд эхлээд түр нэр өгнө.
  const moving = input.filter((v) => v.id !== undefined && ((b) => b.sku !== v.sku || b.color !== v.color || b.size !== v.size)(byId.get(v.id!)!));
  for (const v of moving) {
    await tx.update(s.productVariants).set({ sku: `~${v.id}~${Date.now()}`, color: `~${v.id}`, size: null }).where(eq(s.productVariants.id, v.id!));
  }

  let stockChanged = false;
  for (const [position, v] of input.entries()) {
    const fields = { sku: v.sku, color: v.color, size: v.size, priceMnt: v.priceMnt, compareAtMnt: v.compareAtMnt, lowStockThreshold: v.lowStockThreshold, position };
    if (v.id === undefined) {
      await tx.insert(s.productVariants).values({ productId, ...fields, stock: v.stock });
      stockChanged = true;
      continue;
    }
    await tx.update(s.productVariants).set(fields).where(eq(s.productVariants.id, v.id));
    const expected = v.expectedStock ?? byId.get(v.id)!.stock;
    if (v.stock !== expected) {
      const [row] = await tx
        .update(s.productVariants)
        .set({ stock: v.stock })
        .where(and(eq(s.productVariants.id, v.id), eq(s.productVariants.stock, expected)))
        .returning({ id: s.productVariants.id });
      if (!row) {
        const [now] = await tx.select({ stock: s.productVariants.stock }).from(s.productVariants).where(eq(s.productVariants.id, v.id));
        throw new Refusal(`«${v.sku}»: нөөц өөрчлөгдсөн байна (одоо ${now?.stock ?? 0}). Хуудсаа дахин ачаалж шалгана уу.`);
      }
      stockChanged = true;
    }
  }
  return stockChanged;
}
