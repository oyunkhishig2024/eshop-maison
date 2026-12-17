import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import * as s from "@/db/schema";
import { callbackSecrets, verifyClient } from "@/lib/verifymn";
import { VerifyError } from "@/lib/verifymn/client";
import { pathCandidates, verifyCallback } from "@/lib/verifymn/signature";
import { checkPayment } from "@/server/payments";

const status = (code: number) => new Response(null, { status: code });

// Verify.MN төлөгдөхөд дуудна. 2xx биш бол 1, 5, 30 мин, 2 цагийн дараа дахина.
export async function GET(request: NextRequest) {
  const signature = request.headers.get("x-verify-signature");
  if (!verifyCallback(signature, pathCandidates(request.url), callbackSecrets())) {
    console.warn("[callback] rejected: bad or expired signature"); // гарын үсэг, нууцыг log-д бичихгүй
    return status(401);
  }

  // Callback-ийн status, amount-д итгэхгүй: манай бүртгэлтэй тулгаад Verify-ээс дахин асууна.
  const query = request.nextUrl.searchParams;
  const invoiceId = query.get("invoiceId");
  if (!invoiceId) return status(400);
  const [payment] = await db.select({ id: s.payments.id, orderId: s.payments.orderId }).from(s.payments).where(eq(s.payments.invoiceId, invoiceId));
  if (!payment || String(payment.orderId) !== query.get("order")) return status(404);

  try {
    const result = await checkPayment(payment.id, "callback", verifyClient());
    if (result.stockChanged) revalidateTag("products", "max");
    // Verify хараахан PAID гэж хариулаагүй бол дахин илгээлгэнэ.
    return status(result.status === "open" ? 503 : 200);
  } catch (e) {
    if (!(e instanceof VerifyError)) throw e;
    await db.insert(s.paymentEvents).values({ invoiceId, source: "callback", type: "check_failed", error: e.message });
    return status(503);
  }
}
