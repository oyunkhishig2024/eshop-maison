// Verify.MN имэйл: зөвхөн бэлэн загвар (type + data), чөлөөт текст байхгүй.
// Талбарын дүрэм: https://verify.mn/docs/templates.md. Дүрэм зөрвөл Verify.MN 400 буцааж и-мэйл явахгүй,
// тиймээс энд урьдчилан хэвийн болгоно. Цэвэр функцууд: сүлжээ, DB, нууц утга хэрэглэхгүй.

export type EmailPayload =
  | { type: "receipt.payment"; data: { ref: string; items: ReceiptItem[]; amount: number; date: string } }
  | { type: "order.shipped" | "order.delivered"; data: { orderId: string; amount: number } }
  | { type: "payment.refunded"; data: { amount: number; ref: string } };

export type ReceiptItem = { name: string; qty: number; unitPrice: number };

export const MAX_RECEIPT_ITEMS = 20;
const MAX_ITEM_NAME = 40;

/** Барааны нэр: 40 хүртэл тэмдэгт, холбоосгүй. */
export function receiptName(name: string, options?: string | null): string {
  const full = [name, options].filter(Boolean).join(" · ");
  const clean = full.replace(/(https?:\/\/|www\.)\S*/gi, "").replace(/\s+/g, " ").trim() || "Бараа";
  const chars = [...clean];
  return chars.length <= MAX_ITEM_NAME ? clean : `${chars.slice(0, MAX_ITEM_NAME - 1).join("").trimEnd()}…`;
}

/**
 * Баримтын мөрүүд: бараа, хүргэлт. 20-иос хэтэрвэл үлдсэнийг нэг мөрөнд нэгтгэнэ,
 * ингэснээр мөрүүдийн нийлбэр захиалгын дүнтэй үргэлж таарна.
 */
export function receiptItems(items: { name: string; options?: string | null; qty: number; unitPriceMnt: number }[], shippingMnt: number): ReceiptItem[] {
  const lines: ReceiptItem[] = items.map((i) => ({ name: receiptName(i.name, i.options), qty: i.qty, unitPrice: i.unitPriceMnt }));
  if (shippingMnt > 0) lines.push({ name: "Хүргэлт", qty: 1, unitPrice: shippingMnt });
  if (lines.length <= MAX_RECEIPT_ITEMS) return lines;
  const rest = lines.slice(MAX_RECEIPT_ITEMS - 1);
  const sum = rest.reduce((n, l) => n + l.qty * l.unitPrice, 0);
  return [...lines.slice(0, MAX_RECEIPT_ITEMS - 1), { name: `Бусад ${rest.length} мөр`, qty: 1, unitPrice: sum }];
}

/** YYYY-MM-DD, Улаанбаатарын цагаар. */
export const ubDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Загварын `ref`, `orderId`: латин үсэг, тоо, зураас, 16 хүртэл тэмдэгт. */
export const SAFE_ID = /^[A-Za-z0-9-]{1,16}$/;
