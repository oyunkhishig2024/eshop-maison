import { z } from "zod";

// Stylist чатын client, server хоёрт нийтлэг: хүсэлтийн хэлбэр, урсгалын event-үүд, хязгаарууд.

/** Fingerprint visitor бүрд өдөрт (Улаанбаатарын цагаар) өгөх үнэгүй мессеж. */
export const STYLIST_DAILY_CREDITS = 3;
export const MAX_CHAT_MESSAGES = 20;
export const MAX_CHAT_MESSAGE_CHARS = 2000;
export const MAX_SHOWN_PRODUCTS = 3;

export const chatRequest = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(MAX_CHAT_MESSAGE_CHARS) }))
    .min(1)
    .max(MAX_CHAT_MESSAGES)
    .refine((m) => m.at(-1)?.role === "user", "Сүүлийн мессеж хэрэглэгчийнх байна."),
  /** live: Fingerprint-ийн event_id. mock: browser-ийн санамсаргүй дугаар. */
  eventId: z.string().trim().min(1).max(200),
});
export type ChatRequest = z.infer<typeof chatRequest>;

export type OrderCardData = {
  id: number;
  number: string;
  status: string;
  date: string;
  totalMnt: number;
  items: { name: string; qty: number }[];
};

/** `/api/chat` POST хариу: мөр бүр нэг JSON (NDJSON). */
export type StylistEvent =
  | { type: "text"; delta: string }
  | { type: "products"; slugs: string[] }
  | { type: "order"; order: OrderCardData }
  | { type: "error"; message: string };

export type CreditsResponse = { left: number; limit: number };
