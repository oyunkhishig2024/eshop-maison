import { z } from "zod";
import { PRODUCT_STATUSES } from "@/db/schema";
import { SLUG_PATTERN } from "@/lib/slug";

// Админы бүтээгдэхүүний форм. Client, server хоёул ижил хэлбэрийг ашигладаг; server нь зургийн URL-ийг нэмж шалгана.

export const MAX_IMAGES = 10;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullable());
const money = z.int("Үнэ бүхэл тоо байна.").min(0).max(1_000_000_000);

const color = z.object({
  name: text(40).min(1, "Өнгөний нэрийг бөглөнө үү."),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Өнгөний код #RRGGBB хэлбэртэй байна."),
  image: z.string().max(500).optional(),
});

const variant = z.object({
  id: z.int().positive().optional(),
  sku: text(40).regex(/^[A-Za-z0-9._-]+$/, "SKU зөвхөн латин үсэг, тоо, . _ - агуулна."),
  color: optionalText(40),
  size: optionalText(20),
  priceMnt: money.min(1, "Үнэ 0-ээс их байна."),
  compareAtMnt: money.nullable(),
  stock: z.int("Нөөц бүхэл тоо байна.").min(0).max(100_000),
  /** Хуудсыг ачаалах үеийн нөөц: өөрчилсөн бол л шинэчилж, хооронд нь худалдан авсан бол дарж бичихгүй. */
  expectedStock: z.int().min(0).nullable().optional(),
  lowStockThreshold: z.int().min(0).max(10_000),
});

const media = z.object({ type: z.enum(["image", "video"]), url: z.string().max(500), alt: text(200) });

export const productShape = z.object({
  id: z.int().positive().optional(),
  /** Хуудсыг ачаалах үеийн updatedAt: өөр хүн хооронд нь хадгалсан бол татгалзана. */
  version: z.string().max(40).optional(),
  name: text(120).min(2, "Нэр 2-оос дээш тэмдэгт байна."),
  slug: text(80).regex(SLUG_PATTERN, "Slug зөвхөн жижиг латин үсэг, тоо, зураасаас бүрдэнэ (жиш. merino-sweater)."),
  description: text(4000),
  highlights: z.array(text(200).min(1)).max(8),
  categoryId: z.int().positive(),
  brand: text(80),
  tags: z.array(text(30).min(1)).max(20),
  specs: z.array(z.tuple([text(60).min(1), text(300).min(1)])).max(20),
  colors: z.array(color).max(20),
  status: z.enum(PRODUCT_STATUSES),
  seoTitle: optionalText(70),
  seoDescription: optionalText(160),
  media: z.array(media).max(MAX_IMAGES + 1),
  variants: z.array(variant).max(100),
});

export type ProductInput = z.input<typeof productShape>;
type Parsed = z.output<typeof productShape>;

/** `isMediaUrl`: зөвхөн манай ImageKit эсвэл seed-ийн /images/ зам. Дурын гаднын URL хадгалахгүй. */
export function parseProduct(raw: unknown, isMediaUrl: (url: string) => boolean) {
  return productShape.superRefine((p: Parsed, ctx) => {
    const issue = (message: string, path: (string | number)[] = []) => ctx.addIssue({ code: "custom", message, path });
    p.media.forEach((m, i) => isMediaUrl(m.url) || issue("Зургийн хаяг буруу байна. ImageKit-ээр дамжуулан байршуулна уу.", ["media", i, "url"]));
    if (p.media.filter((m) => m.type === "image").length > MAX_IMAGES) issue(`Зураг хамгийн ихдээ ${MAX_IMAGES}.`, ["media"]);
    if (p.media.filter((m) => m.type === "video").length > 1) issue("Видео нэг л байна.", ["media"]);

    const skus = new Set<string>();
    const combos = new Set<string>();
    const colorNames = new Set(p.colors.map((c) => c.name));
    if (colorNames.size !== p.colors.length) issue("Өнгөний нэр давхцсан байна.", ["colors"]);
    p.colors.forEach((c, i) => c.image && !isMediaUrl(c.image) && issue("Өнгөний зургийн хаяг буруу байна.", ["colors", i, "image"]));
    p.variants.forEach((v, i) => {
      const sku = v.sku.toLowerCase();
      if (skus.has(sku)) issue(`SKU «${v.sku}» давхцсан байна.`, ["variants", i, "sku"]);
      skus.add(sku);
      const combo = JSON.stringify([v.color, v.size]);
      if (combos.has(combo)) issue("Өнгө, хэмжээний ижил хувилбар давхцсан байна.", ["variants", i, "size"]);
      combos.add(combo);
      if (v.compareAtMnt !== null && v.compareAtMnt <= v.priceMnt) issue("Хуучин үнэ нь үнээс их байх ёстой.", ["variants", i, "compareAtMnt"]);
      if (v.color && !colorNames.has(v.color)) issue(`«${v.color}» өнгийг «Өнгө» хэсэгт нэмээгүй байна.`, ["variants", i, "color"]);
      if (!v.color && p.colors.length) issue("Өнгөтэй барааны хувилбар бүр өнгөө сонгоно.", ["variants", i, "color"]);
    });
    if (p.status === "active") {
      if (!p.variants.length) issue("Нийтлэхийн өмнө дор хаяж нэг хувилбар нэмнэ үү.", ["variants"]);
      if (!p.media.some((m) => m.type === "image")) issue("Нийтлэхийн өмнө дор хаяж нэг зураг оруулна уу.", ["media"]);
      if (!p.description) issue("Нийтлэхийн өмнө тайлбараа бичнэ үү.", ["description"]);
    }
  }).safeParse(raw);
}
