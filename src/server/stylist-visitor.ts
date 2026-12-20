import "server-only";
import { env } from "@/lib/env";
import { fingerprintServer } from "@/server/fingerprint";

export type VisitorCheck = { ok: true; visitorId: string } | { ok: false; status: number; message: string };

/** event_id-ийн хүчинтэй хугацаа: хуучин event-ийг дахин ашиглахыг хаана. */
const MAX_EVENT_AGE_MS = 2 * 60_000;

/**
 * Visitor ID-г client-аас биш, Fingerprint-ийн Server API-аас eventId-аар авна.
 * Bot, replay, хуучирсан event-ийг татгалзана. Лавлах хүсэлт алдвал татгалзана (fail closed).
 */
export async function identifyVisitor(eventId: string): Promise<VisitorCheck> {
  if (env.STYLIST_MODE === "mock") {
    // Түлхүүргүй хөгжүүлэлт, e2e: зөвхөн энэ горимд, browser-ийн санамсаргүй дугаар.
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(eventId)) return { ok: false, status: 400, message: "Буруу хүсэлт." };
    return { ok: true, visitorId: `mock:${eventId}` };
  }

  const client = fingerprintServer();
  if (!client) return { ok: false, status: 503, message: "Stylist түр ажиллахгүй байна." };

  let event;
  try {
    event = await client.getEvent(eventId);
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    // Олдохгүй, буруу event: хэрэглэгчийн хүсэлт. Бусад нь манай талын эсвэл сүлжээний алдаа.
    if (status === 404 || status === 400) return { ok: false, status: 403, message: "Төхөөрөмжийг таньж чадсангүй. Хуудсаа шинэчлээд дахин оролдоно уу." };
    console.error("[stylist] fingerprint lookup failed", status ?? (err as Error).name);
    return { ok: false, status: 503, message: "Төхөөрөмжийн шалгалт түр амжилтгүй боллоо. Дахин оролдоно уу." };
  }

  const deny = (reason: string, message = "Төхөөрөмжийг баталгаажуулж чадсангүй."): VisitorCheck => {
    // Шалтгааныг л бичнэ (visitor id, signal-ийн утга биш).
    console.warn("[stylist] visitor denied:", reason);
    return { ok: false, status: 403, message };
  };
  if (event.source !== "device") return deny("not-device");
  const visitorId = event.identification?.visitor_id;
  if (!visitorId) return deny("no-visitor");
  if (event.replayed) return deny("replayed");
  // timestamp тоо биш бол шалгалт чимээгүй давахгүйн тулд татгалзана.
  if (!Number.isFinite(event.timestamp) || Date.now() - event.timestamp > MAX_EVENT_AGE_MS) return deny("stale", "Хугацаа хэтэрсэн. Дахин оролдоно уу.");
  // bot тодорхойгүй (төлөвлөгөөнд Bot Detection байхгүй) бол хаахгүй; илэрсэн бол (bad, good) хаана.
  if (event.bot !== undefined && event.bot !== "not_detected") return deny(`bot:${event.bot}`);
  return { ok: true, visitorId };
}
