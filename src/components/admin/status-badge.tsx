import type { OrderStatus } from "@/db/schema";
import { Badge } from "@/components/ui/badge";
import { ORDER_STATUS_LABEL } from "@/lib/orders";

const VARIANT: Record<OrderStatus, "default" | "secondary" | "outline" | "destructive"> = {
  pending: "secondary",
  paid: "default",
  processing: "default",
  shipped: "outline",
  delivered: "outline",
  cancelled: "secondary",
  refunded: "destructive",
  partially_refunded: "destructive",
};

export const OrderStatusBadge = ({ status }: { status: OrderStatus }) => <Badge variant={VARIANT[status]}>{ORDER_STATUS_LABEL[status]}</Badge>;
