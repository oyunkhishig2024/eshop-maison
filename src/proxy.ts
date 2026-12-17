import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

// Зөвхөн redirect. Authorization биш: хуудас, action, route handler бүр requireUser()/requireAdmin()-ээр дахин шалгана.
// Google-ээс буцахад verifier-ийг солих ажил мөн энд хийгддэг.
const SIGN_IN = "/auth/sign-in";
const VERIFIER = "neon_auth_session_verifier";
const protect = auth.middleware({ loginUrl: SIGN_IN });

export default async function proxy(request: NextRequest) {
  const response = await protect(request);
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

export const config = {
  matcher: [
    "/account/:path*",
    "/wishlist",
    "/checkout/:path*",
    "/admin/:path*",
    { source: "/((?!api|_next).*)", has: [{ type: "query", key: "neon_auth_session_verifier" }] },
  ],
};
