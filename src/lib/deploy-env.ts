/**
 * Ямар орчинд ажиллаж байгааг хостоос үл хамааран тодорхойлно.
 * Vercel: VERCEL_ENV (build, runtime хоёуланд бий). Netlify: CONTEXT зөвхөн build үед байдаг тул
 * next.config.ts түүнийг NETLIFY_CONTEXT болгон кодонд шигтгэнэ. Танихгүй Netlify context-ыг production гэж үзнэ.
 */
export function deployEnv(vercelEnv: string | undefined, netlifyContext: string | undefined): "production" | "preview" | "development" | undefined {
  const netlify = !netlifyContext
    ? undefined
    : netlifyContext === "deploy-preview" || netlifyContext === "branch-deploy"
      ? "preview"
      : netlifyContext === "dev"
        ? "development"
        : "production";
  if (vercelEnv === "production" || netlify === "production") return "production";
  return (vercelEnv as "preview" | "development" | undefined) || netlify;
}
