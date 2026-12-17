import { createHmac, timingSafeEqual } from "node:crypto";

/** Verify.MN callback-ийн `x-verify-signature: t=<unix>,s=<hex64>`; s = HMAC-SHA256(secret, "<t>.<path>?<query>"). */
export const TOLERANCE_SECONDS = 300;
/** Mock горимд нууц тохируулаагүй үед. Production mock горимоор асахгүй. */
export const MOCK_CALLBACK_SECRET = "mock-callback-secret";

export const signCallback = (secret: string, t: number, pathAndQuery: string) => createHmac("sha256", secret).update(`${t}.${pathAndQuery}`).digest("hex");

/**
 * Next.js route handler-ийн URL query-г дахин encode хийдэг (`:` → `%3A`), харин гарын үсэг ирсэн хэвээрээ тооцогддог.
 * Манай URL-д encoding нь зөрж болох цорын ганц тэмдэгт нь paidAt-ын `:` тул боломжит хэлбэрүүдийг шалгана.
 * Нууцгүйгээр аль нь ч таарахгүй.
 */
export function pathCandidates(url: string) {
  const { pathname, search } = new URL(url);
  const received = pathname + search;
  return [...new Set([received, received.replaceAll("%3A", ":"), received.replaceAll("%3A", "%3a")])];
}

export function verifyCallback(header: string | null, candidates: string[], secrets: string[], now = Date.now() / 1000) {
  const match = /^t=(\d{1,12}),s=([0-9a-f]{64})$/.exec(header ?? "");
  if (!match || Math.abs(now - Number(match[1])) > TOLERANCE_SECONDS) return false;
  const given = Buffer.from(match[2], "hex");
  // Нууц солих үед хуучин, шинэ хоёуланг зөвшөөрнө.
  return secrets.some((secret) => candidates.some((path) => timingSafeEqual(given, Buffer.from(signCallback(secret, Number(match[1]), path), "hex"))));
}
