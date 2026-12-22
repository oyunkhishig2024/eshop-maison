import { render } from "@react-email/components";
import { describe, expect, it } from "vitest";
import { AdminAlert, OrderConfirmation, OrderDelivered, OrderRefunded, OrderShipped } from "@/emails/order-emails";
import type { EmailOrder } from "@/emails/types";
import { isReservedAddress, isTransientEmailError } from "@/lib/email-rules";

const order: EmailOrder = {
  number: "ORD-1042",
  date: "2026.12.20",
  appUrl: "https://shop.example.mn",
  orderUrl: "https://shop.example.mn/account/orders/1042",
  items: [
    { name: "Цэгэн хээтэй аяга, 2 ширхэг", options: null, qty: 1, unitPriceMnt: 145000, imageUrl: "https://shop.example.mn/images/p-speckled-mug-set.jpg" },
    { name: "Меринос ноосон цамц", options: "Oat · M", qty: 2, unitPriceMnt: 345000, imageUrl: "https://ik.imagekit.io/x/a.jpg" },
  ],
  subtotalMnt: 835000,
  shippingMnt: 0,
  totalMnt: 835000,
  taxMnt: 75909,
  shippingMethod: "стандарт",
  address: { name: "Номин Б.", phone: "99112233", lines: "Улаанбаатар, Сүхбаатар, 3-р хороо, 7-р байр" },
};

describe("isReservedAddress", () => {
  it.each(["a@example.com", "b@EXAMPLE.org", "c@mail.example.net", "d@shop.test", "e@x.invalid", "f@localhost", "g@app.localhost"])("%s: туршилтын хаяг", (email) => {
    expect(isReservedAddress(email)).toBe(true);
  });
  it.each(["a@gmail.com", "b@company.mn", "c@notexample.com", "d@example.com.mn", "e@testing.mn"])("%s: бодит хаяг", (email) => {
    expect(isReservedAddress(email)).toBe(false);
  });
});

describe("isTransientEmailError", () => {
  it("хязгаар, серверийн алдаа, нэргүй (сүлжээ) бол дахин оролдоно", () => {
    for (const name of ["rate_limit_exceeded", "daily_quota_exceeded", "internal_server_error", "application_error", undefined]) expect(isTransientEmailError(name)).toBe(true);
  });
  it("буруу хүсэлт, түлхүүр, домэйн бол дахин оролдохгүй", () => {
    for (const name of ["validation_error", "invalid_api_key", "invalid_from_address", "missing_required_field", "restricted_api_key"]) expect(isTransientEmailError(name)).toBe(false);
  });
});

describe("и-мэйлийн загвар", () => {
  // React текст зангилааг <!-- --> -ээр тусгаарладаг: шалгахдаа авч хаяна.
  const html = async (el: Parameters<typeof render>[0]) => (await render(el)).replaceAll("<!-- -->", "");
  const text = (el: Parameters<typeof render>[0]) => render(el, { plainText: true });

  it("баталгаажуулах: дугаар, бараа, дүн, НӨАТ, хаяг, холбоос", async () => {
    const el = OrderConfirmation({ order });
    const [h, t] = [await html(el), await text(el)];
    for (const part of ["ORD-1042", "Цэгэн хээтэй аяга", "Oat · M", "2 ширхэг", "835,000₮", "Үнэгүй", "75,909₮", "Номин Б.", "99112233", "7-р байр", "https://shop.example.mn/account/orders/1042"]) {
      expect(h, part).toContain(part);
    }
    expect(t).toContain("ORD-1042");
    expect(t).not.toContain("<");
    expect(h).not.toContain("undefined");
    expect(h).toContain('lang="mn"');
  });

  it("НӨАТ төлөгч биш (татвар 0) бол НӨАТ-ын мөр гарахгүй", async () => {
    const h = await html(OrderConfirmation({ order: { ...order, taxMnt: 0 } }));
    expect(h).not.toContain("НӨАТ");
    expect(h).toContain("835,000₮");
  });

  it("хүргэлтэд гарсан: tracking байвал харуулж, байхгүй бол хоосон хайрцаг гаргахгүй", async () => {
    const withTracking = await html(OrderShipped({ order, carrier: "Өөрийн жолооч", trackingNumber: "T-99" }));
    expect(withTracking).toContain("Өөрийн жолооч · T-99");
    const without = await html(OrderShipped({ order, carrier: null, trackingNumber: null }));
    expect(without).not.toContain("Хүргэлтийн тэмдэглэл");
  });

  it("хүргэгдсэн: сэтгэгдэл бичих холбоос", async () => {
    const h = await html(OrderDelivered({ order }));
    expect(h).toContain("Сэтгэгдэл бичих");
    expect(h).toContain("https://shop.example.mn/account/orders/1042");
  });

  it("буцаалт: бүтэн ба хэсэгчилсэн гарчиг, нийт буцаасан дүн", async () => {
    const partial = await html(OrderRefunded({ order, amountMnt: 145000, refundedMnt: 145000, full: false }));
    expect(partial).toContain("Хэсэгчилсэн буцаалт хийгдлээ");
    expect(partial).toContain("145,000₮ / 835,000₮");
    const full = await html(OrderRefunded({ order, amountMnt: 835000, refundedMnt: 835000, full: true }));
    expect(full).toContain("Буцаалт хийгдлээ");
    expect(full).not.toContain("Хэсэгчилсэн");
  });

  it("админы анхааруулга", async () => {
    const h = await html(AdminAlert({ appUrl: order.appUrl, title: "Бараа дуусах дөхлөө", lines: ["Аяга · SKU-1: 2 ширхэг үлдлээ"], link: { href: "https://shop.example.mn/admin/inventory", label: "Нөөц харах" } }));
    expect(h).toContain("Аяга · SKU-1: 2 ширхэг үлдлээ");
    expect(h).toContain("https://shop.example.mn/admin/inventory");
  });

  it("хэрэглэгчийн өгөгдөл HTML болж гарахгүй (escape)", async () => {
    const evil = { ...order, items: [{ ...order.items[0], name: '<img src=x onerror="alert(1)">' }] };
    const h = await html(OrderConfirmation({ order: evil }));
    expect(h).not.toContain('<img src=x onerror');
    expect(h).toContain("&lt;img");
  });
});
