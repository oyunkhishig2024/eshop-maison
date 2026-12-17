import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import { authUsers } from "@/db/schema";
import { auth } from "./server";

export type SessionUser = { id: string; name: string; email: string; role: "admin" | "user" };

/**
 * Хүсэлт бүрд нэг удаа. Cookie уншдаг тул дуудагчаа <Suspense> дотор байрлуулна.
 * Neon Auth session-ийг cookie-д 5 минут кэшлэдэг тул role болон хэрэглэгч устсан эсэхийг DB-ээс уншина:
 * эрх хасах, account устгах нь шууд үйлчилнэ.
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  await connection(); // prerender энд зогсоно, SDK cookie-д хүрэхээс өмнө
  const sessionUser = (await auth.getSession()).data?.user;
  if (!sessionUser) return null;
  const [row] = await db
    .select({ id: authUsers.id, name: authUsers.name, email: authUsers.email, role: authUsers.role })
    .from(authUsers)
    .where(eq(authUsers.id, sessionUser.id));
  return row ? { ...row, role: row.role === "admin" ? "admin" : "user" } : null;
});

/** `next`: нэвтэрсний дараа буцах энэ хуудасны path. */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect(next ? `/auth/sign-in?next=${encodeURIComponent(next)}` : "/auth/sign-in");
  return user;
}

export async function requireAdmin(next?: string): Promise<SessionUser> {
  const user = await requireUser(next);
  if (user.role !== "admin") redirect("/");
  return user;
}
