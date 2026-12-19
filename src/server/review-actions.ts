"use server";

import { refresh, updateTag } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { reviewInput } from "@/lib/reviews";
import { allow } from "./rate-limit";
import { saveReview } from "./reviews";

// "use server": export бүр гаднаас дуудагдаж болно. Нэвтрэлт, эрх, оролтыг энд өөрөө шалгана.

export type ReviewResult = { ok: true } | { ok: false; error: string };

export async function submitReviewAction(raw: unknown): Promise<ReviewResult> {
  const user = await requireUser("/account/orders");
  const input = reviewInput.safeParse(raw);
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? "Оруулсан мэдээлэл буруу байна." };
  if (!(await allow(`review:${user.id}`, 10, 3600))) return { ok: false, error: "Хэт олон оролдлого. Түр хүлээгээд дахин оролдоно уу." };

  const result = await saveReview(user, input.data);
  if (!result.ok) return result;
  updateTag("products"); // сэтгэгдэл, дундаж үнэлгээ бүхий кэш
  refresh();
  return { ok: true };
}
