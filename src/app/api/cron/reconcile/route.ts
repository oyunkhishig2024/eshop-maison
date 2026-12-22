import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { verifyClient } from "@/lib/verifymn";
import { reconcileReceipts } from "@/server/ebarimt";
import { reconcile } from "@/server/payments";
import { clearOldRateLimits } from "@/server/rate-limit";
import { flushEmails } from "@/server/email";
import { clearOldAiUsage } from "@/server/stylist-credits";

export const maxDuration = 60;

function same(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

// `Authorization: Bearer <CRON_SECRET>`: Vercel cron (vercel.json) эсвэл Netlify-ийн хуваарьт функц (netlify/functions/reconcile.mts).
export async function GET(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  if (!env.CRON_SECRET || !same(header, `Bearer ${env.CRON_SECRET}`)) return new Response(null, { status: 401 });
  const verify = verifyClient();
  const result = await reconcile(verify);
  const receipts = env.EBARIMT_ENABLED ? await reconcileReceipts({ verify, enabled: true }) : null;
  // Callback, hook-аар илгээгдээгүй (унасан, түр алдаатай) и-мэйлүүдийг гүйцээнэ.
  const emails = await flushEmails();
  await clearOldRateLimits();
  await clearOldAiUsage();
  if (result.stockChanged) revalidateTag("products", "max");
  return Response.json({ ...result, receipts, emails });
}
