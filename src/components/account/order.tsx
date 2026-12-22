import Image from "next/image";
import type { Address, orderItems, orders } from "@/db/schema";
import { formatMnt } from "@/lib/utils";

type Order = typeof orders.$inferSelect;
type Item = typeof orderItems.$inferSelect;

export function OrderItems({ items }: { items: Item[] }) {
  return (
    <ul className="divide-y">
      {items.map((i) => (
        <li key={i.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
          <span className="bg-muted relative size-16 shrink-0 overflow-hidden rounded-xl">
            {i.imageUrl && <Image src={i.imageUrl} alt="" fill sizes="64px" loading="eager" className="object-cover" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{i.name}</span>
            <span className="text-muted-foreground text-sm">{[i.options, `${i.qty} ширхэг`].filter(Boolean).join(" · ")}</span>
          </span>
          <span className="text-sm font-medium tabular-nums">{formatMnt(i.unitPriceMnt * i.qty)}</span>
        </li>
      ))}
    </ul>
  );
}

export function OrderTotals({ order }: { order: Order }) {
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Бараа</dt>
        <dd className="tabular-nums">{formatMnt(order.subtotalMnt)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Хүргэлт</dt>
        <dd className="tabular-nums">{order.shippingMnt ? formatMnt(order.shippingMnt) : "Үнэгүй"}</dd>
      </div>
      <div className="flex justify-between border-t pt-3 text-base font-semibold">
        <dt>Нийт</dt>
        <dd className="tabular-nums">{formatMnt(order.totalMnt)}</dd>
      </div>
      {order.refundedMnt > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Буцаагдсан</dt>
          <dd className="tabular-nums">−{formatMnt(order.refundedMnt)}</dd>
        </div>
      )}
      {order.taxMnt > 0 && (
        <div className="text-muted-foreground flex justify-between text-xs">
          <dt>Үүнээс НӨАТ</dt>
          <dd className="tabular-nums">{formatMnt(order.taxMnt)}</dd>
        </div>
      )}
    </dl>
  );
}

export function AddressLines({ address }: { address: Address }) {
  return (
    <address className="text-muted-foreground text-sm leading-6 not-italic">
      <span className="text-foreground block font-medium">{address.name}</span>
      {address.phone}
      <br />
      {[address.city, address.district && `${address.district} дүүрэг`, address.khoroo && `${address.khoroo}-р хороо`].filter(Boolean).join(", ")}
      <br />
      {address.detail}
    </address>
  );
}
