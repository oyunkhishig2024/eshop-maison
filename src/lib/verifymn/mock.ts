import { randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { VerifyError, type CreatedInvoice, type Invoice, type VerifyClient } from "./client";

// Verify.MN-ийн оронд хөгжүүлэлтэд. Төлөв санах ойд: server дахин асахад алга болно.

type Entry = { key: string; body: string; created: CreatedInvoice; invoice: Invoice };
export type MockStore = Map<string, Entry>;

const shared = ((globalThis as { __verifyMock?: MockStore }).__verifyMock ??= new Map());

export function mockClient(store: MockStore = shared) {
  return {
    async createInvoice(body, idempotencyKey) {
      const same = [...store.values()].find((e) => e.key === idempotencyKey);
      if (same) {
        if (same.body !== body) throw new VerifyError(422, "IDEMPOTENCY_CONFLICT");
        return same.created;
      }
      const invoiceId = `mock-${randomUUID()}`;
      const { amount } = JSON.parse(body) as { amount: number };
      const created: CreatedInvoice = {
        invoiceId,
        amount,
        qrText: `MOCK-${invoiceId}`,
        qrImage: placeholderPng(invoiceId),
        urls: [{ name: "Туршилтын банк", logo: "", link: `mockbank://q?qPay_QRcode=${invoiceId}` }],
        expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      };
      store.set(invoiceId, { key: idempotencyKey, body, created, invoice: { invoiceId, status: "OPEN", amount } });
      return created;
    },
    async getInvoice(invoiceId) {
      const entry = store.get(invoiceId);
      if (!entry) throw new VerifyError(404, "NOT_FOUND");
      return { ...entry.invoice };
    },
    /** Төлөгч төлснийг дуурайна. */
    pay(invoiceId: string, amount: number) {
      const invoice: Invoice = { invoiceId, status: "PAID", amount, paidAt: new Date().toISOString() };
      const entry = store.get(invoiceId);
      if (entry) entry.invoice = invoice;
      else store.set(invoiceId, { key: invoiceId, body: "", created: {} as CreatedInvoice, invoice });
    },
  } satisfies VerifyClient & { pay: (invoiceId: string, amount: number) => void };
}

/** QR шиг харагдах жижиг PNG (уншигдахгүй): бодит API-тай ижил base64 хэлбэр. */
function placeholderPng(seed: string) {
  const cells = 21;
  const scale = 8;
  const side = cells * scale;
  const raw = Buffer.alloc((side + 1) * side); // мөр бүр filter byte-аар эхэлнэ
  let bits = crc32(seed);
  const dark = Array.from({ length: cells * cells }, (_, i) => {
    if (i % 24 === 0) bits = crc32(`${seed}:${i}`);
    return ((bits >>> (i % 24)) & 1) === 1;
  });
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) raw[y * (side + 1) + 1 + x] = dark[Math.floor(y / scale) * cells + Math.floor(x / scale)] ? 0 : 255;
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header[8] = 8; // 8-bit, grayscale
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]).toString("base64");
}
