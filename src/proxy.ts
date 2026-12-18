import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

// Зөвхөн redirect. Authorization биш: хуудас, action, route handler бүр requireUser()/requireAdmin()-ээр дахин шалгана.
// Google-ээс буцахад verifier-ийг солих ажил мөн энд хийгддэг.
const SIGN_IN = "/auth/sign-in";
const VERIFIER = "neon_auth_session_verifier";
const GUARDED = ["/account", "/wishlist", "/checkout", "/admin"];
const protect = auth.middleware({ loginUrl: SIGN_IN });

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Нийтийн хуудсанд ч ажиллана, гэхдээ хэзээ ч redirect хийхгүй. Neon Auth session-ийг cookie-д 5 минут кэшлэж,
  // өдөрт нэг удаа шинэчилдэг. Шинэчлэлт cookie бичдэг, харин Server Component cookie бичиж чадахгүй
  // (header-ийн getUser() унана). Cookie-г proxy шинэчилнэ.
  const guarded = GUARDED.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const run = guarded ? protect : auth.middleware({ loginUrl: SIGN_IN, publicRoutes: [/[^/]/.test(pathname) ? pathname : "/"] });
  const response = await run(request);
  const location = response.headers.get("location");
  if (location) {
    const url = new URL(location, request.url);
    // SDK нь анхны path-ыг дамжуулдаггүй тул ?next= болгож нэмнэ.
    if (url.pathname === SIGN_IN) {
      const from = request.nextUrl.clone();
      from.searchParams.delete(VERIFIER);
      url.search = "";
      url.searchParams.set("next", from.pathname + from.search);
      response.headers.set("location", url.toString());
    }
  }
  return response;
}

// Бүх хуудас. API болон файл (icon.svg, robots.txt гэх мэт) орохгүй.
export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
