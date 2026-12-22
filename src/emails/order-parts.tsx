import { Column, Hr, Img, Row, Section, Text } from "@react-email/components";
import { formatMnt } from "@/lib/utils";
import { color, small } from "./layout";
import type { EmailOrder } from "./types";

export function Items({ order }: { order: EmailOrder }) {
  return (
    <Section style={{ margin: "8px 0 4px" }}>
      {order.items.map((item, i) => (
        <Row key={i} style={{ marginBottom: 14 }}>
          <Column style={{ width: 64, verticalAlign: "top" }}>
            <Img src={item.imageUrl} alt="" width={52} height={65} style={{ borderRadius: 8, objectFit: "cover", backgroundColor: color.line }} />
          </Column>
          <Column style={{ verticalAlign: "top" }}>
            <Text style={{ margin: 0, fontSize: 14, lineHeight: "20px", fontWeight: 600 }}>{item.name}</Text>
            <Text style={small}>{[item.options, `${item.qty} ширхэг`].filter(Boolean).join(" · ")}</Text>
          </Column>
          <Column style={{ verticalAlign: "top", textAlign: "right", width: 110 }}>
            <Text style={{ margin: 0, fontSize: 14, lineHeight: "20px" }}>{formatMnt(item.unitPriceMnt * item.qty)}</Text>
          </Column>
        </Row>
      ))}
    </Section>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Row>
      <Column>
        <Text style={{ margin: "2px 0", fontSize: strong ? 15 : 14, fontWeight: strong ? 700 : 400, color: strong ? color.text : color.muted }}>{label}</Text>
      </Column>
      <Column style={{ textAlign: "right" }}>
        <Text style={{ margin: "2px 0", fontSize: strong ? 15 : 14, fontWeight: strong ? 700 : 400 }}>{value}</Text>
      </Column>
    </Row>
  );
}

export function Totals({ order }: { order: EmailOrder }) {
  return (
    <Section>
      <Hr style={{ borderColor: color.line, margin: "8px 0" }} />
      <Line label="Бараа" value={formatMnt(order.subtotalMnt)} />
      <Line label={`Хүргэлт (${order.shippingMethod})`} value={order.shippingMnt ? formatMnt(order.shippingMnt) : "Үнэгүй"} />
      <Line label="Нийт" value={formatMnt(order.totalMnt)} strong />
      {order.taxMnt > 0 && <Text style={{ ...small, marginTop: 4 }}>Үнэд НӨАТ багтсан (үүнээс НӨАТ {formatMnt(order.taxMnt)}).</Text>}
    </Section>
  );
}

export function Address({ order }: { order: EmailOrder }) {
  return (
    <Section style={{ margin: "20px 0 4px" }}>
      <Text style={{ margin: "0 0 4px", fontSize: 12, letterSpacing: 1, textTransform: "uppercase", color: color.muted }}>Хүргэх хаяг</Text>
      <Text style={{ margin: 0, fontSize: 14, lineHeight: "22px" }}>
        {order.address.name}
        <br />
        {order.address.phone}
        <br />
        {order.address.lines}
      </Text>
    </Section>
  );
}
