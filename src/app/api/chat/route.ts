import { getContext } from "@netlify/functions";
import { getCatalog } from "@/server/catalog";
import { getUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { chatRequest, STYLIST_DAILY_CREDITS, type CreditsResponse, type StylistEvent } from "@/lib/stylist";
import { allow } from "@/server/rate-limit";
import { runMockStylist, runStylist } from "@/server/stylist";
import { creditsLeft, giveBackCredit, takeCredit } from "@/server/stylist-credits";
import { recentOrdersFor } from "@/server/stylist-orders";
import { identifyVisitor } from "@/server/stylist-visitor";

export const maxDuration = 60;

const noStore = { "cache-control": "no-store" };
const fail = (status: number, message: string, extra?: Record<string, unknown>) => Response.json({ error: message, ...extra }, { status, headers: noStore });

/** Netlify дээр баримтжуулсан эх сурвалж нь context.ip. Бусад орчинд getContext хоосон, header-ээс авна. */
function netlifyIp() {
  try {
    return getContext()?.ip;
  } catch {
    return undefined;
  }
}

function clientIp(request: Request) {
  return netlifyIp() ?? request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Үлдсэн үнэгүй мессеж. Төхөөрөмжийн шалгалт хийнэ, эрх хасахгүй. */
export async function GET(request: Request) {
  const eventId = new URL(request.url).searchParams.get("event") ?? "";
  if (!eventId || eventId.length > 200) return fail(400, "Буруу хүсэлт.");
  // Fingerprint-ийн дуудлагыг хамгаална: нэг IP-ээс цагт 120 хүртэл.
  if (!(await allow(`chat-credits:ip:${clientIp(request)}`, 120, 3600))) return fail(429, "Хэт олон хүсэлт. Түр хүлээнэ үү.");
  const who = await identifyVisitor(eventId);
  if (!who.ok) return fail(who.status, who.message);
  const body: CreditsResponse = { left: await creditsLeft(who.visitorId), limit: STYLIST_DAILY_CREDITS };
  return Response.json(body, { headers: noStore });
}

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 100_000) return fail(413, "Хүсэлт хэт том байна.");
  const parsed = chatRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Буруу хүсэлт.");
  const { messages, eventId } = parsed.data;

  // OpenAI, Fingerprint-ийн зардлыг хамгаалах нөөц хязгаар: нэг IP-ээс цагт 60 мессеж.
  if (!(await allow(`chat:ip:${clientIp(request)}`, 60, 3600))) return fail(429, "Хэт олон хүсэлт. Түр хүлээнэ үү.");

  const who = await identifyVisitor(eventId);
  if (!who.ok) return fail(who.status, who.message);

  const credit = await takeCredit(who.visitorId);
  if (!credit.ok) return fail(429, "Өнөөдрийн үнэгүй мессеж дууссан. Маргааш дахин ирээрэй.", { left: 0 });

  // Нэвтэрсэн бол өөрийнх нь захиалгууд. Нэвтрээгүй бол null.
  let setup: Awaited<ReturnType<typeof prepare>>;
  try {
    setup = await prepare();
  } catch (err) {
    console.error("[stylist] prepare failed", (err as Error).name);
    await giveBackCredit(who.visitorId, credit.day).catch(() => {});
    return fail(500, "Алдаа гарлаа. Дахин оролдоно уу.");
  }

  const run = env.STYLIST_MODE === "mock" ? runMockStylist : runStylist;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: StylistEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        for await (const event of run({ messages, ...setup, signal: request.signal })) send(event);
      } catch (err) {
        // Хэрэглэгч өөрөө таславал эрх буцаахгүй. OpenAI-ийн алдаа бол буцаана.
        if (!request.signal.aborted) {
          console.error("[stylist] run failed", (err as Error).name, (err as Error).message.slice(0, 120));
          await giveBackCredit(who.visitorId, credit.day).catch(() => {});
          send({ type: "error", message: "Stylist хариулж чадсангүй. Эрх тань буцаагдлаа, дахин оролдоно уу." });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { ...noStore, "content-type": "application/x-ndjson; charset=utf-8", "x-credits-left": String(credit.left) },
  });
}

async function prepare() {
  const [catalog, user] = await Promise.all([getCatalog(), getUser()]);
  return { catalog, orders: user ? await recentOrdersFor(user.id) : null };
}
