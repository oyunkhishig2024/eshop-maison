// И-мэйлийн цэвэр дүрмүүд (server, тест хоёрт нийтлэг). Нууц утга, сүлжээ хэрэглэхгүй.

/** RFC 2606 / 6761-д тусгайлан хадгалсан хаяг: seed, тест хэрэглэгч. Бодит хүнд хүрэхгүй тул илгээхгүй. */
export function isReservedAddress(email: string) {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  if (/(^|\.)example\.(com|org|net)$/.test(domain)) return true;
  return /\.(test|invalid|example|localhost)$/.test(domain) || domain === "localhost";
}

/** Resend-ийн алдааны нэр. Дахин оролдвол өөрөө зассан байж болох алдаа (хязгаар, түр саатал) эсэх. */
const TRANSIENT = new Set(["rate_limit_exceeded", "daily_quota_exceeded", "monthly_quota_exceeded", "application_error", "internal_server_error", "concurrent_idempotent_requests"]);

export const isTransientEmailError = (name: string | null | undefined) => !name || TRANSIENT.has(name);

export const MAX_EMAIL_ATTEMPTS = 5;
