export type Finding = { level: "error" | "warn" | "info"; message: string };

const host = (url?: string) => {
  try {
    return url ? new URL(url).hostname : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Production-д гаргахын өмнөх шалгалт. VERCEL_ENV=production гэж үзээд env-ийг жинхэнэ схемээр шалгана.
 * Мессежэд зөвхөн хувьсагчийн нэр орно: утга хэзээ ч хэвлэгдэхгүй.
 */
// parseEnv-ийг гаднаас авна: scripts/preflight.ts Node-оор шууд ажилладаг тул ".ts" өргөтгөлтэй import хэрэгтэй, энд хэрэггүй.
export function preflight(source: Record<string, string | undefined>, parseEnv: (s: Record<string, string | undefined>) => unknown): Finding[] {
  const out: Finding[] = [];
  const env = { ...source, VERCEL_ENV: "production" };

  try {
    parseEnv(env);
  } catch (e) {
    for (const line of (e as Error).message.split("\n").slice(1)) if (line.trim()) out.push({ level: "error", message: line.trim() });
  }

  const get = (k: string) => (source[k] === "" ? undefined : source[k]);
  const appHost = host(get("NEXT_PUBLIC_APP_URL"));
  if (get("NEXT_PUBLIC_APP_URL") && (!get("NEXT_PUBLIC_APP_URL")!.startsWith("https://") || appHost === "localhost")) {
    out.push({ level: "error", message: "NEXT_PUBLIC_APP_URL: production-д https://бодит-домайн байх ёстой (callback, и-мэйл дэх холбоос, sitemap үүгээр үүснэ)" });
  }
  if (get("EMAIL_FROM")?.includes("yourdomain")) out.push({ level: "error", message: "EMAIL_FROM: жишээ утга хэвээр байна" });
  if (get("EMAIL_FROM") && !get("EMAIL_FROM")!.includes("@")) out.push({ level: "error", message: "EMAIL_FROM: и-мэйл хаяг байх ёстой, жишээ нь Maison <orders@домайн>" });
  if (get("DATABASE_URL") && !host(get("DATABASE_URL"))?.includes("-pooler")) out.push({ level: "warn", message: "DATABASE_URL: Neon-ий pooled (-pooler) хост биш бололтой. Аппын урсгал pooled холболт ашиглах ёстой" });
  if (get("DATABASE_URL_UNPOOLED") && host(get("DATABASE_URL_UNPOOLED"))?.includes("-pooler")) out.push({ level: "warn", message: "DATABASE_URL_UNPOOLED: pooled хост байна. Migration-д direct холболт хэрэгтэй" });
  if (get("DATABASE_URL_TEST") && host(get("DATABASE_URL_TEST")) === host(get("DATABASE_URL"))) out.push({ level: "error", message: "DATABASE_URL_TEST нь DATABASE_URL-тай ижил DB руу заасан" });
  if (get("SHOW_MOCK_AI") === "true") out.push({ level: "warn", message: "SHOW_MOCK_AI=true: production-д ямар ч байсан нуугдана, гэхдээ унтрааж болно" });
  if (get("EBARIMT_ENABLED") !== "true") out.push({ level: "info", message: "EBARIMT_ENABLED=false: ЕБаримт автоматаар гарахгүй. Баримт олгох үүргийг нягтлангаар баталгаажуулна" });
  out.push({ level: "info", message: get("NEXT_PUBLIC_VAT_PAYER") === "true" ? "NEXT_PUBLIC_VAT_PAYER=true: үнэд НӨАТ багтсан гэж харуулна. Verify.MN-ийн eBarimt тохиргоо мөн НӨАТ төлөгчөөр бүртгэгдсэн байх ёстой" : "NEXT_PUBLIC_VAT_PAYER=false: НӨАТ-гүй (хувь хүн, НӨАТ төлөгч биш). Төлөгч болбол true болгоно" });
  if (get("VERIFY_MN_CALLBACK_SECRET_PREVIOUS")) out.push({ level: "info", message: "VERIFY_MN_CALLBACK_SECRET_PREVIOUS тохируулсан: нууц солиж дууссаны дараа устгана" });
  return out;
}
