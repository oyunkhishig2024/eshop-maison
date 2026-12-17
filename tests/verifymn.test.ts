import { describe, expect, it, vi } from "vitest";
import { isRetryable, liveClient, VerifyError, withRetry } from "@/lib/verifymn/client";
import { mockClient } from "@/lib/verifymn/mock";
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
