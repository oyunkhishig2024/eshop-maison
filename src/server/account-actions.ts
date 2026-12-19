"use server";

import { eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/db";
import { authUsers } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { requireUser } from "@/lib/auth/session";
import { profileInput } from "@/lib/reviews";
import { z } from "zod";
import { allow } from "./rate-limit";

// "use server": export бүр гаднаас дуудагдаж болно. Нэвтрэлт, оролтыг энд өөрөө шалгана.

export type AccountResult = { ok: true } | { ok: false; error: string };

export async function updateProfileAction(raw: unknown): Promise<AccountResult> {
  const user = await requireUser("/account");
  const input = profileInput.safeParse(raw);
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? "Оруулсан мэдээлэл буруу байна." };
  if (!(await allow(`profile:${user.id}`, 20, 3600))) return { ok: false, error: "Хэт олон оролдлого. Түр хүлээгээд дахин оролдоно уу." };
  // Имэйлийг өөрчилдөггүй: зөвхөн нэр. Neon Auth-ийн албан ёсны API-аар.
  const result = await auth.updateUser({ name: input.data.name });
  if (result.error) return { ok: false, error: "Нэрийг хадгалж чадсангүй. Дахин оролдоно уу." };
  refresh();
  return { ok: true };
}

/**
 * Account устгах. Neon Auth-ийн `delete-user` endpoint идэвхгүй (404) тул spec-ийн дагуу:
 * session-ийг хааж, дараа нь neon_auth.user мөрийг устгана. session, account, сагс, wishlist, сэтгэгдэл cascade-аар алга болно;
 * захиалга user_id = null болж, нягтлангийн бүртгэлд үлдэнэ.
 */
export async function deleteAccountAction(raw: unknown): Promise<AccountResult> {
  const user = await requireUser("/account");
  const input = z.object({ confirmEmail: z.string().trim().max(254) }).safeParse(raw);
  if (!input.success || input.data.confirmEmail.toLowerCase() !== user.email.toLowerCase()) return { ok: false, error: "Имэйл хаяг таарсангүй." };
  if (user.role === "admin") return { ok: false, error: "Админ эрхтэй бүртгэлийг устгах боломжгүй. Эхлээд эрхийг нь хасуулна уу." };
  if (!(await allow(`delete-account:${user.id}`, 5, 3600))) return { ok: false, error: "Хэт олон оролдлого. Түр хүлээгээд дахин оролдоно уу." };

  // Төлбөр хүлээж буй захиалга байвал нөөц hold, нээлттэй нэхэмжлэх үлддэг тул эхлээд төлөх эсвэл цуцлуулна.
  const pending = await db.execute<{ n: number }>(sql`select count(*)::int as n from orders where user_id = ${user.id} and status = 'pending'`);
  if ((pending.rows[0]?.n ?? 0) > 0) return { ok: false, error: "Төлбөр хүлээж буй захиалга байна. Төлөх эсвэл цуцалсны дараа устгана уу." };

  try {
    await auth.signOut();
  } catch {
    // Session мөр доор cascade-аар устах тул cookie үлдсэн ч нэвтэрсэн гэж тооцогдохгүй (getUser DB-ээс уншдаг).
  }
  await db.delete(authUsers).where(eq(authUsers.id, user.id));
  await db.execute(sql`delete from rate_limits where key like ${`%:${user.id}`}`);
  return { ok: true };
}
