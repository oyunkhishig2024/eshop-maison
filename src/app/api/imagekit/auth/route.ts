import { getUploadAuthParams } from "@imagekit/next/server";
import { getUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { allow } from "@/server/rate-limit";

// ImageKit-ийн хөтөлбөрийн гарын үсэг: зөвхөн админд. Private key зөвхөн энд (сервер) ашиглагдана.
export async function GET() {
  const user = await getUser();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== "admin") return new Response(null, { status: 403 });
  const publicKey = env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY;
  const privateKey = env.IMAGEKIT_PRIVATE_KEY;
  const urlEndpoint = env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;
  if (!publicKey || !privateKey || !urlEndpoint) return Response.json({ error: "ImageKit тохируулаагүй байна." }, { status: 503 });
  if (!(await allow(`imagekit:${user.id}`, 60, 600))) return Response.json({ error: "Хэт олон хүсэлт." }, { status: 429 });

  // Гарын үсэг 10 минут хүчинтэй, нэг удаагийн token-той.
  const auth = getUploadAuthParams({ privateKey, publicKey, expire: Math.floor(Date.now() / 1000) + 600 });
  return Response.json({ ...auth, publicKey, urlEndpoint }, { headers: { "Cache-Control": "no-store" } });
}
