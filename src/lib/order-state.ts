// Захиалгын төлөвийн дүрэм. Цэвэр функц: server, client, тест бүгд ижил дүрмийг ашиглана.
import type { OrderStatus, PaymentStatus } from "@/db/schema";
import { formatMnt } from "@/lib/utils";

/** Админ зөвхөн нэг алхам урагш шилжүүлнэ. paid-ийг зөвхөн төлбөрийн баталгаажуулалт тавина. */
export const FULFILLMENT = ["paid", "processing", "shipped", "delivered"] as const;
export type Stage = (typeof FULFILLMENT)[number];

const stageIndex = (status: string) => FULFILLMENT.indexOf(status as Stage);

/** Биелэлтийн аль шатанд хүрсэн. partially_refunded нь шатыг нууж байдаг тул түүхээс гаргана. */
export function stageOf(status: OrderStatus, history: readonly OrderStatus[]): Stage | null {
  if (stageIndex(status) >= 0) return status as Stage;
  if (status !== "partially_refunded") return null;
  return FULFILLMENT[Math.max(0, ...history.map(stageIndex))];
}

/**
 * Админы дараагийн зөвшөөрөгдөх алхам (байхгүй бол null).
 * Цуцлалт (pending → cancelled), буцаалт болон хожуу төлбөр (cancelled → paid) өөр замаар явна.
 */
export function nextFulfillment(status: OrderStatus, history: readonly OrderStatus[]): Stage | null {
  const stage = stageOf(status, history);
  const i = stage ? stageIndex(stage) : -1;
  return i >= 0 && i < FULFILLMENT.length - 1 ? FULFILLMENT[i + 1] : null;
}

const REFUNDABLE: readonly OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded"];

/** Төлбөр орсон захиалгад л буцаалт бүртгэнэ. Нөөц дууссан хожуу төлбөр (cancelled + paid_needs_refund) мөн орно. */
export function canRefund(status: OrderStatus, paymentStatus?: PaymentStatus | null) {
  return REFUNDABLE.includes(status) || (status === "cancelled" && paymentStatus === "paid_needs_refund");
}

export const refundLeft = (order: { totalMnt: number; refundedMnt: number }) => order.totalMnt - order.refundedMnt;

export const refundStatus = (totalMnt: number, refundedMnt: number): "refunded" | "partially_refunded" => (refundedMnt >= totalMnt ? "refunded" : "partially_refunded");

/** Буцаалтын дүнгийн шалгалт: алдааны мессеж, зөв бол null. */
export function checkRefundAmount(order: { status: OrderStatus; totalMnt: number; refundedMnt: number }, amountMnt: number): string | null {
  if (!Number.isInteger(amountMnt) || amountMnt <= 0) return "Буцаах дүн 0-ээс их бүхэл тоо байна.";
  const left = refundLeft(order);
  if (left <= 0) return "Энэ захиалгыг бүтнээр нь буцаасан байна.";
  if (amountMnt > left) return `Буцаах боломжтой үлдэгдэл ${formatMnt(left)}.`;
  if (order.status === "cancelled" && amountMnt !== left) return "Цуцлагдсан захиалгын төлбөрийг бүтнээр нь буцаана.";
  return null;
}

export const ORDER_TABS = [
  { key: "all", label: "Бүгд", statuses: null },
  { key: "unfulfilled", label: "Бэлтгэх", statuses: ["paid", "processing"] },
  { key: "shipped", label: "Хүргэлтэд", statuses: ["shipped"] },
  { key: "delivered", label: "Хүргэгдсэн", statuses: ["delivered"] },
  { key: "refunded", label: "Буцаагдсан", statuses: ["refunded", "partially_refunded"] },
  { key: "cancelled", label: "Цуцлагдсан", statuses: ["cancelled"] },
  { key: "pending", label: "Төлбөр хүлээж буй", statuses: ["pending"] },
] as const satisfies readonly { key: string; label: string; statuses: readonly OrderStatus[] | null }[];

export type OrderTab = (typeof ORDER_TABS)[number]["key"];

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  creating: "Үүсгэж байна",
  open: "Хүлээж байна",
  paid: "Төлөгдсөн",
  expired: "Хугацаа дууссан",
  create_failed: "Үүсгэж чадаагүй",
  amount_mismatch: "Дүн зөрсөн",
  paid_needs_refund: "Буцаалт шаардлагатай",
};

export const REFUND_METHODS = ["Банкны шилжүүлэг", "Бэлнээр"] as const;
