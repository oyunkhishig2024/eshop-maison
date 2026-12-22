import type { NextConfig } from "next";

const onNetlify = process.env.NETLIFY === "true";

/** NEXT_PUBLIC_APP_URL тохируулаагүй бол Netlify-ийн өгсөн хаяг: production-д үндсэн домайн, preview-д тухайн deploy-ийнх. */
function appUrl() {
  if (process.env.NEXT_PUBLIC_APP_URL || !onNetlify) return process.env.NEXT_PUBLIC_APP_URL;
  const { CONTEXT, URL: site, DEPLOY_PRIME_URL: deploy } = process.env;
  return (CONTEXT && CONTEXT !== "production" ? deploy || site : site)?.replace(/^http:/, "https:");
}
const derivedAppUrl = appUrl();

/**
 * Одоогоор сайт нийтийн демо: Netlify дээр DEMO_MODE тохируулаагүй бол асаалттай (src/lib/env-schema.ts).
 * VERIFY_MN_MODE=live эсвэл DEMO_MODE=false тохируулмагц унтарч, production-ий бүх шаардлага үйлчилнэ.
 */
const demoMode = process.env.DEMO_MODE || (onNetlify && process.env.VERIFY_MN_MODE !== "live" ? "true" : "false");

const nextConfig: NextConfig = {
  /* config options here */
  // Netlify-ийн CONTEXT зөвхөн build үед байдаг: production хамгаалалт runtime-д ажиллахын тулд шигтгэнэ (src/lib/deploy-env.ts).
  env: {
    NETLIFY_CONTEXT: onNetlify ? (process.env.CONTEXT ?? "production") : "",
    DEMO_MODE: demoMode,
    ...(derivedAppUrl ? { NEXT_PUBLIC_APP_URL: derivedAppUrl } : {}),
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Product images uploaded from the admin editor are served by ImageKit.
  images: { remotePatterns: [new URL("https://ik.imagekit.io/**")] },
  // Content-Security-Policy ороогүй: Fingerprint, ImageKit, hls видео, inline script-тэй нягт тохируулах (nonce) шаардлагатай тул тусад нь.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
