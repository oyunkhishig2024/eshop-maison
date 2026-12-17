import type { OrderStatus } from "@/db/schema";

export const orderNumber = (id: number) => `ORD-${id}`;

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Төлбөр хүлээж байна",
  paid: "Төлөгдсөн",
  processing: "Бэлтгэж байна",
  shipped: "Хүргэлтэд гарсан",
  delivered: "Хүргэгдсэн",
  cancelled: "Цуцлагдсан",
  refunded: "Буцаагдсан",
  partially_refunded: "Хэсэгчлэн буцаагдсан",
};
