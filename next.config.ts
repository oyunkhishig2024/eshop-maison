import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Netlify-ийн CONTEXT зөвхөн build үед байдаг: production хамгаалалт runtime-д ажиллахын тулд шигтгэнэ (src/lib/deploy-env.ts).
  env: { NETLIFY_CONTEXT: process.env.NETLIFY === "true" ? (process.env.CONTEXT ?? "production") : "" },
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
