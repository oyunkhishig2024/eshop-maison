import { z } from "zod";

/** "Hannah Wells" → "Hannah W.", "Бат-Эрдэнэ Батаа" → "Бат-Эрдэнэ Б.". Овог нэр нэг үгтэй бол хэвээр. */
export function reviewerName(fullName: string): string {
  const parts = fullName.normalize("NFKC").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Худалдан авагч";
  const first = parts[0].slice(0, 30);
  if (parts.length === 1) return first;
  const initial = [...parts[parts.length - 1]][0].toLocaleUpperCase("mn");
  return `${first} ${initial}.`;
}

export const reviewInput = z.object({
  productId: z.int().positive().max(2_147_483_647),
  rating: z.int("Од сонгоно уу.").min(1, "Од сонгоно уу.").max(5, "Од сонгоно уу."),
  title: z.string().trim().min(2, "Гарчаа бичнэ үү.").max(100, "Гарчийг 100 тэмдэгтээс богино бичнэ үү."),
  body: z.string().trim().min(10, "Сэтгэгдэл хамгийн багадаа 10 тэмдэгт байна.").max(2000, "Сэтгэгдлийг 2000 тэмдэгтээс богино бичнэ үү."),
});
export type ReviewInput = z.input<typeof reviewInput>;

export const profileInput = z.object({ name: z.string().trim().min(2, "Нэр 2-оос дээш тэмдэгт байна.").max(80, "Нэр 80 тэмдэгтээс хэтрэхгүй.") });
