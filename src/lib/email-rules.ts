// И-мэйлийн цэвэр дүрмүүд (server, тест хоёрт нийтлэг). Нууц утга, сүлжээ хэрэглэхгүй.

/** RFC 2606 / 6761-д тусгайлан хадгалсан хаяг: seed, тест хэрэглэгч. Бодит хүнд хүрэхгүй тул илгээхгүй. */
export function isReservedAddress(email: string) {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  if (/(^|\.)example\.(com|org|net)$/.test(domain)) return true;
  return /\.(test|invalid|example|localhost)$/.test(domain) || domain === "localhost";
}

export const MAX_EMAIL_ATTEMPTS = 5;
