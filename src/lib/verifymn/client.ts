import { z } from "zod";

// Verify.MN QPay (OpenAPI 1.42.0). Зөвхөн хоёр endpoint; цуцлах, буцаах API байхгүй.

const BASE_URL = "https://api.verify.mn";

const bankLink = z.object({ name: z.string(), logo: z.string().default(""), link: z.string() });
const createdInvoice = z.object({
  invoiceId: z.string().min(1),
  amount: z.number().int(),
  qrText: z.string(),
  qrImage: z.string(),
  urls: z.array(bankLink),
  expiresAt: z.iso.datetime({ offset: true }),
});
const invoice = z.object({
  invoiceId: z.string().min(1),
  status: z.enum(["OPEN", "PAID", "EXPIRED"]),
  amount: z.number().int(),
  paidAt: z.iso.datetime({ offset: true }).nullish(),
});

// eBarimt: lottery, qrData зөвхөн эхний хариунд ирнэ. Албан ёсны журмаар өөрсдөө хадгалахгүй, хэрэглэгчид шууд харуулна.
const issuedReceipt = z.object({
  ddtd: z.string().min(1),
  status: z.string(),
  amount: z.number(),
  vat: z.number(),
  lottery: z.string().nullish(),
  qrData: z.string().nullish(),
  date: z.string().nullish(),
});
const returnedReceipt = z.object({ ddtd: z.string(), status: z.literal("RETURNED") });
// Имэйл: 202 QUEUED. Дараа нь SENT эсвэл FAILED болно (FAILED бол хураамж буцна).
const queuedEmail = z.object({ requestId: z.string().min(1), status: z.string() });

export type CreatedInvoice = z.infer<typeof createdInvoice>;
export type Invoice = z.infer<typeof invoice>;
export type IssuedReceipt = z.infer<typeof issuedReceipt>;
export type QueuedEmail = z.infer<typeof queuedEmail>;

export interface VerifyClient {
  /** `body` нь хадгалсан JSON яг тэр чигээрээ: ижил key-гээр давтахад байт нэг бүр ижил байх ёстой. */
  createInvoice(body: string, idempotencyKey: string): Promise<CreatedInvoice>;
  getInvoice(invoiceId: string): Promise<Invoice>;
  /** eBarimt баримт гаргана. `body` нь хадгалсан JSON яг тэр чигээрээ (ижил key-тэй давтахад). */
  issueReceipt(body: string, idempotencyKey: string): Promise<IssuedReceipt>;
  /** Баримтыг бүтнээр нь цуцална. */
  cancelReceipt(ddtd: string): Promise<void>;
  /** Бэлэн загвараар имэйл илгээнэ ({to, type, data}). Ижил key давтахад давхар имэйл явахгүй. */
  sendEmail(body: string, idempotencyKey: string): Promise<QueuedEmail>;
}

/** status 0 = сүлжээ эсвэл timeout: хүсэлт хүрсэн эсэх тодорхойгүй. */
export class VerifyError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`Verify.MN ${status} ${code}`);
    this.name = "VerifyError";
  }
}

export const isRetryable = (e: unknown) =>
  e instanceof VerifyError && (e.status === 0 || e.status >= 500 || e.status === 424 || e.status === 429 || e.code === "IDEMPOTENCY_IN_PROGRESS");

/** Дэлгүүрийн эзэн өөрөө засах ёстой алдаа. */
const OPERATOR_CODES = [
  "UNAUTHORIZED",
  "INSUFFICIENT_BALANCE",
  "SCOPE_NOT_ALLOWED",
  "RESTRICTED",
  "IP_NOT_ALLOWED",
  "SERVICE_DISABLED",
  "SETTINGS_INCOMPLETE",
  "ACCOUNT_FROZEN",
  "IDEMPOTENCY_CONFLICT",
  "BRAND_PENDING",
  "BRAND_NOT_SET",
];
export const isOperatorError = (code: string) => OPERATOR_CODES.includes(code);

/** Дахин оролдож болох алдаанд ижил хүсэлтээ давтана. */
export async function withRetry<T>(fn: () => Promise<T>, delaysMs = [500, 1500]): Promise<T> {
  for (const delay of delaysMs) {
    try {
      return await fn();
    } catch (e) {
      if (!isRetryable(e)) throw e;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return fn();
}

export function liveClient(apiKey: string, fetcher: typeof fetch = fetch): VerifyClient {
  async function call<T>(schema: z.ZodType<T>, path: string, timeoutMs: number, init: RequestInit = {}): Promise<T> {
    let res: Response;
    let json: unknown;
    try {
      res = await fetcher(BASE_URL + path, {
        ...init,
        headers: { Authorization: `Bearer ${apiKey}`, ...init.headers },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      json = await res.json().catch(() => null);
    } catch {
      throw new VerifyError(0, "NETWORK");
    }
    // Салаалалт message биш code талбараар.
    if (!res.ok) throw new VerifyError(res.status, z.object({ code: z.string() }).safeParse(json).data?.code ?? "UNKNOWN");
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new VerifyError(502, "BAD_RESPONSE");
    return parsed.data;
  }

  return {
    createInvoice: (body, idempotencyKey) =>
      call(createdInvoice, "/qpay/invoices", 8_000, { method: "POST", body, headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey } }),
    // Callback 3 секундэд хариулах ёстой тул богино.
    getInvoice: (invoiceId) => call(invoice, `/qpay/invoices/${encodeURIComponent(invoiceId)}`, 2_500),
    // Хэрэглэгчийн хүсэлтийн дотор гардаг тул хэт удаан хүлээхгүй.
    issueReceipt: (body, idempotencyKey) =>
      call(issuedReceipt, "/ebarimt/receipts", 10_000, { method: "POST", body, headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey } }),
    sendEmail: (body, idempotencyKey) =>
      call(queuedEmail, "/email", 8_000, { method: "POST", body, headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey } }),
    cancelReceipt: async (ddtd) => void (await call(returnedReceipt, `/ebarimt/receipts/${encodeURIComponent(ddtd)}`, 10_000, { method: "DELETE" })),
  };
}
