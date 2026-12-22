import { describe, expect, it, vi } from "vitest";
import { isRetryable, liveClient, VerifyError, withRetry } from "@/lib/verifymn/client";
import { mockClient, newReceipts } from "@/lib/verifymn/mock";
import { pathCandidates, signCallback, verifyCallback } from "@/lib/verifymn/signature";

const SECRET = "test-secret";
const NOW = 1_800_000_000;
const sent = "/api/verify/qpay/callback?order=1001&invoiceId=b7e2&status=PAID&amount=180000&paidAt=2026-10-12T06:31:02.000Z";
const header = (path: string, t = NOW, secret = SECRET) => `t=${t},s=${signCallback(secret, t, path)}`;
const check = (h: string | null, url: string, secrets = [SECRET]) => verifyCallback(h, pathCandidates(url), secrets, NOW);

describe("callback гарын үсэг", () => {
  // Next.js route handler-ийн request.url нь paidAt-ын ":"-ийг %3A болгодог.
  const asNextSeesIt = `https://shop.mn${sent.replaceAll(":", "%3A")}`;

  it("Next query-г дахин encode хийсэн ч илгээсэн хэвээр нь тулгана", () => {
    expect(check(header(sent), asNextSeesIt)).toBe(true);
  });
  it("percent-encode хийж илгээсэн бол тэр хэвээр нь тулгана", () => {
    for (const encoded of [sent.replaceAll(":", "%3A"), sent.replaceAll(":", "%3a")]) expect(check(header(encoded), asNextSeesIt)).toBe(true);
  });
  it("дүн, захиалга, нууц, хугацаа өөрчлөгдвөл татгалзана", () => {
    expect(check(header(sent), asNextSeesIt.replace("amount=180000", "amount=1"))).toBe(false);
    expect(check(header(sent), asNextSeesIt.replace("order=1001", "order=1002"))).toBe(false);
    expect(check(header(sent, NOW, "other"), asNextSeesIt)).toBe(false);
    expect(check(header(sent, NOW - 301), asNextSeesIt)).toBe(false);
    expect(check(header(sent, NOW + 301), asNextSeesIt)).toBe(false);
    expect(check(header(sent, NOW - 299), asNextSeesIt)).toBe(true);
    for (const bad of [null, "", "t=1,s=zz", `s=${"a".repeat(64)}`]) expect(check(bad, asNextSeesIt)).toBe(false);
  });
  it("нууц солих үед хуучин, шинэ хоёуланг зөвшөөрнө", () => {
    expect(check(header(sent, NOW, "old"), asNextSeesIt, ["new", "old"])).toBe(true);
    expect(check(header(sent), asNextSeesIt, [])).toBe(false);
  });
});

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const invoice = { invoiceId: "inv-1", amount: 100, qrText: "q", qrImage: "aW1n", urls: [{ name: "Bank", logo: "", link: "bank://q" }], expiresAt: "2026-10-13T06:28:10.000Z" };

describe("Verify.MN client", () => {
  it("алдааг message биш status, code-оор ангилна", async () => {
    const client = liveClient("vrf_x", vi.fn().mockResolvedValue(reply(402, { code: "INSUFFICIENT_BALANCE", message: "..." })));
    await expect(client.createInvoice("{}", "k")).rejects.toMatchObject({ status: 402, code: "INSUFFICIENT_BALANCE" });
    const offline = liveClient("vrf_x", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(offline.getInvoice("inv-1")).rejects.toMatchObject({ status: 0, code: "NETWORK" });
    const garbage = liveClient("vrf_x", vi.fn().mockResolvedValue(reply(200, { status: "??" })));
    await expect(garbage.getInvoice("inv-1")).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });

  it("имэйл: POST /email, Idempotency-Key ба body яг дамжина; 202 QUEUED хариуг хүлээн авна", async () => {
    const fetcher = vi.fn().mockResolvedValue(reply(202, { requestId: "req-9", status: "QUEUED", price: 10, charged: true, createdAt: "2026-12-22T00:00:00.000Z" }));
    const body = '{"to":"a@gmail.com","type":"order.shipped","data":{"orderId":"ORD-1","amount":1000}}';
    await expect(liveClient("vrf_x", fetcher).sendEmail(body, "shipped-order-1")).resolves.toEqual({ requestId: "req-9", status: "QUEUED" });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.verify.mn/email");
    expect(init).toMatchObject({ method: "POST", body, headers: { Authorization: "Bearer vrf_x", "Idempotency-Key": "shipped-order-1", "Content-Type": "application/json" } });
    const brand = liveClient("vrf_x", vi.fn().mockResolvedValue(reply(403, { code: "BRAND_PENDING", message: "..." })));
    await expect(brand.sendEmail(body, "k")).rejects.toMatchObject({ status: 403, code: "BRAND_PENDING" });
  });

  it("424, timeout-д ижил key, ижил body-оор давтана; 402-т давтахгүй", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(reply(424, { code: "THIRD_PARTY" })).mockRejectedValueOnce(new TypeError("timeout")).mockResolvedValue(reply(201, invoice));
    const client = liveClient("vrf_x", fetcher);
    await expect(withRetry(() => client.createInvoice('{"amount":100}', "order-1-a"), [0, 0])).resolves.toMatchObject({ invoiceId: "inv-1" });
    expect(fetcher).toHaveBeenCalledTimes(3);
    for (const [url, init] of fetcher.mock.calls) {
      expect(url).toBe("https://api.verify.mn/qpay/invoices");
      expect(init.body).toBe('{"amount":100}');
      expect(init.headers).toMatchObject({ Authorization: "Bearer vrf_x", "Idempotency-Key": "order-1-a" });
    }
    expect(isRetryable(new VerifyError(409, "IDEMPOTENCY_IN_PROGRESS"))).toBe(true);
    for (const [status, code] of [[402, "INSUFFICIENT_BALANCE"], [409, "SETTINGS_INCOMPLETE"], [422, "IDEMPOTENCY_CONFLICT"], [401, "UNAUTHORIZED"]] as const) {
      expect(isRetryable(new VerifyError(status, code))).toBe(false);
    }
  });

  it("mock: ижил key-д нэг л нэхэмжлэх, өөр агуулгад conflict", async () => {
    const mock = mockClient(new Map());
    const first = await mock.createInvoice('{"amount":500}', "k1");
    expect(await mock.createInvoice('{"amount":500}', "k1")).toEqual(first);
    await expect(mock.createInvoice('{"amount":600}', "k1")).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect(Buffer.from(first.qrImage, "base64").subarray(1, 4).toString()).toBe("PNG");
    expect((await mock.getInvoice(first.invoiceId)).status).toBe("OPEN");
    mock.pay(first.invoiceId, 500);
    expect(await mock.getInvoice(first.invoiceId)).toMatchObject({ status: "PAID", amount: 500 });
  });
});

const receiptReply = { ddtd: "1".padStart(33, "0"), status: "ISSUED", amount: 1000, vat: 90.91, lottery: "AB 12345678", qrData: "qr", date: "2026-10-12 10:00:00" };

describe("eBarimt", () => {
  it("live client: POST /ebarimt/receipts Idempotency-Key-тэй, DELETE ddtd-ээр", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(reply(201, receiptReply)).mockResolvedValueOnce(reply(200, { ddtd: receiptReply.ddtd, status: "RETURNED" }));
    const client = liveClient("vrf_x", fetcher);
    await expect(client.issueReceipt('{"amount":1000}', "rcp-1")).resolves.toMatchObject({ ddtd: receiptReply.ddtd, lottery: "AB 12345678" });
    await client.cancelReceipt(receiptReply.ddtd);
    const [issueCall, cancelCall] = fetcher.mock.calls;
    expect(issueCall[0]).toBe("https://api.verify.mn/ebarimt/receipts");
    expect(issueCall[1]).toMatchObject({ method: "POST", body: '{"amount":1000}', headers: { "Idempotency-Key": "rcp-1" } });
    expect(cancelCall[0]).toBe(`https://api.verify.mn/ebarimt/receipts/${receiptReply.ddtd}`);
    expect(cancelCall[1]).toMatchObject({ method: "DELETE" });
  });

  it("424 RESULT_UNKNOWN болон 409 ALREADY_RETURNED-ийг code-оор ялгана", async () => {
    const client = liveClient("vrf_x", vi.fn().mockResolvedValueOnce(reply(424, { code: "RESULT_UNKNOWN" })).mockResolvedValueOnce(reply(409, { code: "ALREADY_RETURNED" })));
    await expect(client.issueReceipt("{}", "k")).rejects.toMatchObject({ status: 424, code: "RESULT_UNKNOWN" });
    await expect(client.cancelReceipt("x")).rejects.toMatchObject({ status: 409, code: "ALREADY_RETURNED" });
  });

  it("mock: давтан хүсэлтэд lottery, qrData null; өөр агуулгад conflict; байгууллагад lottery үгүй", async () => {
    const mock = mockClient(new Map(), newReceipts());
    const first = await mock.issueReceipt('{"amount":5000}', "k1");
    expect(first.lottery).toBeTruthy();
    expect(first.qrData).toBeTruthy();
    const again = await mock.issueReceipt('{"amount":5000}', "k1");
    expect(again).toMatchObject({ ddtd: first.ddtd, lottery: null, qrData: null });
    await expect(mock.issueReceipt('{"amount":6000}', "k1")).rejects.toMatchObject({ status: 422, code: "IDEMPOTENCY_CONFLICT" });
    const org = await mock.issueReceipt('{"amount":5000,"customerRegNo":"1234567"}', "k2");
    expect(org.lottery).toBeNull();
  });

  it("mock: цуцлалт нэг л удаа, үл мэдэгдэх ddtd 404", async () => {
    const mock = mockClient(new Map(), newReceipts());
    const { ddtd } = await mock.issueReceipt('{"amount":100}', "k");
    await mock.cancelReceipt(ddtd);
    await expect(mock.cancelReceipt(ddtd)).rejects.toMatchObject({ status: 409, code: "ALREADY_RETURNED" });
    await expect(mock.cancelReceipt("nope")).rejects.toMatchObject({ status: 404 });
  });

  it("mock: RESULT_UNKNOWN (баримт гарсан) — ижил key-ээр дахин илгээхэд шинэ баримт үүсэхгүй", async () => {
    const receipts = newReceipts();
    const mock = mockClient(new Map(), receipts);
    mock.failNext("issue", 424, "RESULT_UNKNOWN", true);
    await expect(mock.issueReceipt('{"amount":900}', "k")).rejects.toMatchObject({ code: "RESULT_UNKNOWN" });
    expect(receipts.byDdtd.size).toBe(1);
    const retry = await mock.issueReceipt('{"amount":900}', "k");
    expect(receipts.byDdtd.size).toBe(1);
    expect(retry.lottery).toBeNull();
  });
});
