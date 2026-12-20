import "server-only";
import OpenAI from "openai";
import type { Tool, ResponseInputItem, ResponseOutputItem } from "openai/resources/responses/responses";
import { z } from "zod";
import { env } from "@/lib/env";
import type { Catalog } from "@/lib/catalog";
import { MAX_SHOWN_PRODUCTS, type ChatRequest, type StylistEvent } from "@/lib/stylist";
import { searchItems, toSearchItem } from "@/lib/catalog";
import { stylistInstructions } from "./stylist-prompt";
import { toOrderCard, type StylistOrder } from "./stylist-orders";

/** Загвар нэг газар: солих бол энд л. (2026-12-20: gpt-6.2-sol бодит түлхүүрээр шалгасан.) */
export const STYLIST_MODEL = "gpt-6.2-sol";
const MAX_OUTPUT_TOKENS = 2000;
/** Хэрэгсэл дуудсаны дараах дахин дуудлагын дээд тоо (сүүлийнх нь зөвхөн текст). */
const MAX_ROUNDS = 3;

type Input = { messages: ChatRequest["messages"]; catalog: Catalog; orders: StylistOrder[] | null; signal: AbortSignal };

const productsArgs = z.object({ slugs: z.array(z.string()).max(10) });
const orderArgs = z.object({ number: z.string() });

function tools(catalog: Catalog, orders: StylistOrder[] | null): Tool[] {
  const list: Tool[] = [
    {
      type: "function",
      name: "show_products",
      description: `Хэрэглэгчид барааны карт харуулна (дээд тал нь ${MAX_SHOWN_PRODUCTS}). Зөвхөн каталогийн slug.`,
      strict: true,
      parameters: {
        type: "object",
        properties: { slugs: { type: "array", items: { type: "string", enum: catalog.products.map((p) => p.slug) } } },
        required: ["slugs"],
        additionalProperties: false,
      },
    },
  ];
  if (orders?.length) {
    list.push({
      type: "function",
      name: "show_order",
      description: "Хэрэглэгчид өөрийнх нь нэг захиалгын картыг харуулна.",
      strict: true,
      parameters: {
        type: "object",
        properties: { number: { type: "string", enum: orders.map((o) => o.number) } },
        required: ["number"],
        additionalProperties: false,
      },
    });
  }
  return list;
}

/** OpenAI Responses API-ийн урсгалыг манай NDJSON event болгон хөрвүүлнэ. Алдвал throw хийнэ (дуудагч эрхийг буцаана). */
export async function* runStylist({ messages, catalog, orders, signal }: Input): AsyncGenerator<StylistEvent> {
  if (!env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY тохируулаагүй");
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY, maxRetries: 1, timeout: 60_000 });
  const instructions = stylistInstructions(catalog, orders);
  const toolList = tools(catalog, orders);
  const known = new Set(catalog.products.map((p) => p.slug));
  const input: ResponseInputItem[] = messages.map((m) => ({ role: m.role, content: m.content }));
  let sentText = false;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const stream = await client.responses.create(
      {
        model: STYLIST_MODEL,
        instructions,
        input,
        tools: toolList,
        // Сүүлийн дугаарт заавал текст: хэрэгсэл дуудсаар хариултгүй гацахгүй.
        tool_choice: round === MAX_ROUNDS - 1 ? "none" : "auto",
        reasoning: { effort: "low" },
        max_output_tokens: MAX_OUTPUT_TOKENS,
        // Яриаг OpenAI талд хадгалуулахгүй; reasoning-ийг шифрлэгдсэн хэлбэрээр дараагийн дугаарт дамжуулна.
        store: false,
        include: ["reasoning.encrypted_content"],
        stream: true,
      },
      { signal },
    );

    let output: ResponseOutputItem[] | null = null;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") {
        sentText = true;
        yield { type: "text", delta: event.delta };
      } else if (event.type === "response.completed") {
        output = event.response.output;
      } else if (event.type === "response.failed" || event.type === "response.incomplete" || event.type === "error") {
        throw new Error(`OpenAI: ${event.type}`);
      }
    }
    if (!output) throw new Error("OpenAI: хариу дутуу");

    const calls = output.filter((item) => item.type === "function_call");
    if (!calls.length) {
      if (!sentText) throw new Error("OpenAI: хоосон хариу");
      return;
    }

    input.push(...(output as ResponseInputItem[]));
    for (const call of calls) {
      let result: Record<string, unknown> = { ok: false, error: "Буруу дуудлага" };
      try {
        const args: unknown = JSON.parse(call.arguments);
        if (call.name === "show_products") {
          const slugs = [...new Set(productsArgs.parse(args).slugs.filter((s) => known.has(s)))].slice(0, MAX_SHOWN_PRODUCTS);
          if (slugs.length) yield { type: "products", slugs };
          result = { ok: true, shown: slugs };
        } else if (call.name === "show_order") {
          const order = orders?.find((o) => o.number === orderArgs.parse(args).number);
          if (order) yield { type: "order", order: toOrderCard(order) };
          result = order ? { ok: true, shown: order.number } : { ok: false, error: "Захиалга олдсонгүй" };
        }
      } catch {
        // буруу JSON: загварт алдааг буцаана
      }
      input.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
    }
  }
}

/** Түлхүүргүй хөгжүүлэлт, e2e-д: OpenAI дуудахгүй, каталогоос хайж бэлэн хариулт өгнө. */
export async function* runMockStylist({ messages, catalog, orders }: Input): AsyncGenerator<StylistEvent> {
  const last = messages[messages.length - 1].content;
  const orderHit = orders?.find((o) => last.toUpperCase().includes(o.number));
  if (orderHit) {
    yield { type: "text", delta: `[mock] ${orderHit.number} захиалгын мэдээлэл энд байна.` };
    yield { type: "order", order: toOrderCard(orderHit) };
    return;
  }
  const hits = searchItems(
    last,
    catalog.products.map((p) => ({ ...toSearchItem(p), stock: p.stock })),
  )
    .filter((p) => p.stock > 0)
    .slice(0, MAX_SHOWN_PRODUCTS);
  if (!hits.length) {
    yield { type: "text", delta: "[mock] Тохирох бараа олдсонгүй. Ямар өрөө, ямар зориулалттай эдлэл хайж байгаагаа бичнэ үү." };
    return;
  }
  yield { type: "text", delta: `[mock] «${last.slice(0, 40)}»-д тохирох ${hits.length} бараа олдлоо.` };
  yield { type: "products", slugs: hits.map((h) => h.slug) };
}
