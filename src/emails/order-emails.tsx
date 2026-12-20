import { Button, Section, Text } from "@react-email/components";
import { formatMnt } from "@/lib/utils";
import { button, color, EmailLayout, h1, p, small } from "./layout";
import { Address, Items, Totals } from "./order-parts";
import type { EmailOrder } from "./types";

const OrderButton = ({ order, label }: { order: EmailOrder; label: string }) => (
  <Section style={{ margin: "24px 0 0" }}>
    <Button href={order.orderUrl} style={button}>
      {label}
    </Button>
  </Section>
);

export function OrderConfirmation({ order }: { order: EmailOrder }) {
  return (
    <EmailLayout appUrl={order.appUrl} preview={`${order.number} захиалгын төлбөр баталгаажлаа`}>
      <Text style={h1}>Захиалга баталгаажлаа</Text>
      <Text style={p}>
        Баярлалаа! {order.number} ({order.date}) захиалгын төлбөр орлоо. Бид бараагаа бэлтгэж эхэллээ, хүргэлтэд гармагц дахин мэдэгдэнэ.
      </Text>
      <Items order={order} />
      <Totals order={order} />
      <Address order={order} />
      <OrderButton order={order} label="Захиалгаа харах" />
    </EmailLayout>
  );
}

export function OrderShipped({ order, carrier, trackingNumber }: { order: EmailOrder; carrier: string | null; trackingNumber: string | null }) {
  const note = [carrier, trackingNumber].filter(Boolean).join(" · ");
  return (
    <EmailLayout appUrl={order.appUrl} preview={`${order.number} захиалга хүргэлтэд гарлаа`}>
      <Text style={h1}>Захиалга хүргэлтэд гарлаа</Text>
      <Text style={p}>{order.number} захиалгыг хүргэлтэд гаргалаа. Хүргэлтийн хаяг, мэдээллийг доороос шалгана уу.</Text>
      {note && (
        <Section style={{ backgroundColor: color.bg, borderRadius: 12, padding: "12px 16px", margin: "0 0 16px" }}>
          <Text style={{ ...small, marginBottom: 2 }}>Хүргэлтийн тэмдэглэл</Text>
          <Text style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{note}</Text>
        </Section>
      )}
      <Items order={order} />
      <Address order={order} />
      <OrderButton order={order} label="Захиалгаа харах" />
    </EmailLayout>
  );
}

export function OrderDelivered({ order }: { order: EmailOrder }) {
  return (
    <EmailLayout appUrl={order.appUrl} preview={`${order.number} захиалга хүргэгдлээ`}>
      <Text style={h1}>Захиалга хүргэгдлээ</Text>
      <Text style={p}>{order.number} захиалга хүргэгдсэн гэж бүртгэгдлээ. Бараанд сэтгэл хангалуун байвал бусдад туслах үүднээс сэтгэгдэл үлдээгээрэй.</Text>
      <Items order={order} />
      <OrderButton order={order} label="Сэтгэгдэл бичих" />
    </EmailLayout>
  );
}

export function OrderRefunded({ order, amountMnt, refundedMnt, full }: { order: EmailOrder; amountMnt: number; refundedMnt: number; full: boolean }) {
  return (
    <EmailLayout appUrl={order.appUrl} preview={`${order.number}: ${formatMnt(amountMnt)} буцаалт хийгдлээ`}>
      <Text style={h1}>{full ? "Буцаалт хийгдлээ" : "Хэсэгчилсэн буцаалт хийгдлээ"}</Text>
      <Text style={p}>
        {order.number} захиалгын {formatMnt(amountMnt)}-ийг банкны шилжүүлгээр буцаалаа. Дансанд орох хугацаа банкнаас хамаарна.
      </Text>
      <Section style={{ backgroundColor: color.bg, borderRadius: 12, padding: "12px 16px", margin: "0 0 16px" }}>
        <Text style={{ ...small, marginBottom: 2 }}>Энэ захиалгад нийт буцаасан</Text>
        <Text style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
          {formatMnt(refundedMnt)} / {formatMnt(order.totalMnt)}
        </Text>
      </Section>
      <OrderButton order={order} label="Захиалгаа харах" />
    </EmailLayout>
  );
}

/** Админд: бага үлдэгдэл, төлбөрийн яаралтай анхааруулга. */
export function AdminAlert({ appUrl, title, lines, link }: { appUrl: string; title: string; lines: string[]; link?: { href: string; label: string } }) {
  return (
    <EmailLayout appUrl={appUrl} preview={title}>
      <Text style={h1}>{title}</Text>
      {lines.map((line, i) => (
        <Text key={i} style={p}>
          {line}
        </Text>
      ))}
      {link && (
        <Section style={{ margin: "8px 0 0" }}>
          <Button href={link.href} style={button}>
            {link.label}
          </Button>
        </Section>
      )}
    </EmailLayout>
  );
}
