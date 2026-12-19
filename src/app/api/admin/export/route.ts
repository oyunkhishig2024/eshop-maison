import type { NextRequest } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";
import { exportRows } from "@/server/admin";

const day = z.iso.date();
const query = z
  .object({ kind: z.enum(["orders", "refunds"]).default("orders"), from: day, to: day })
  .refine((q) => q.from <= q.to && Date.parse(q.to) - Date.parse(q.from) <= 366 * 86_400_000, "Огнооны хүрээ буруу (хамгийн ихдээ 366 хоног).");

// Өдөр тутмын тулгалтын CSV. Админ биш бол redirect биш 401/403 (файл татах холбоос).
export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== "admin") return new Response(null, { status: 403 });

  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  const { kind, from, to } = parsed.data;

  const { header, rows } = await exportRows(kind, from, to);
  return new Response(toCsv(header, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="maison-${kind}-${from}_${to}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
