"use client";

import { useVisitorData } from "@fingerprint/react";
import { ArrowUpIcon, SparklesIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_CHAT_MESSAGE_CHARS, MAX_CHAT_MESSAGES, type CreditsResponse, type OrderCardData, type StylistEvent } from "@/lib/stylist";
import { cn, formatMnt } from "@/lib/utils";
import { GIFTS_UNDER_MNT } from "@/lib/constants";
import { ChatOrderCard, ChatProductCard } from "./chat-cards";
import { useStylist } from "./stylist-provider";

type Part = { kind: "text"; text: string } | { kind: "products"; slugs: string[] } | { kind: "order"; order: OrderCardData };
type Message = { id: number; role: "user" | "assistant"; parts: Part[]; failed?: boolean };

const SUGGESTIONS = [
  `${formatMnt(GIFTS_UNDER_MNT)} хүртэлх бэлгийн санаа`,
  "Зочны өрөөнд тохирох зүйл санал болго",
  "Өвөлд өмсөх дулаан зүйл",
  "Миний захиалга хаана явна вэ?",
];

const textOf = (m: Message) => m.parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join("");

/** Төхөөрөмж таних: live бол Fingerprint-ийн event_id, mock бол browser-ийн санамсаргүй дугаар. */
export function StylistPanel({ mode }: { mode: "live" | "mock" }) {
  return mode === "live" ? <LivePanel /> : <Chat getEventId={mockVisitorId} />;
}

function LivePanel() {
  const { getData } = useVisitorData({ immediate: false });
  const getEventId = useCallback(async () => (await getData()).event_id, [getData]);
  return <Chat getEventId={getEventId} />;
}

async function mockVisitorId() {
  let id = localStorage.getItem("stylist-visitor");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("stylist-visitor", id);
  }
  return id;
}

const IDENTIFY_ERROR = "Төхөөрөмжийг таньж чадсангүй. Хуудсаа шинэчилж, зар хаагч (adblock)-ийг унтраагаад дахин оролдоно уу.";

function Chat({ getEventId }: { getEventId: () => Promise<string> }) {
  const { open, setOpen, draft } = useStylist();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [credits, setCredits] = useState<CreditsResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const nextId = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const appliedDraft = useRef<number | null>(null);
  const creditsRequested = useRef(false);

  // Анх нээхэд үлдсэн эрхийг асууна (эрх хасахгүй).
  useEffect(() => {
    if (!open || creditsRequested.current) return;
    creditsRequested.current = true;
    (async () => {
      try {
        const res = await fetch(`/api/chat?event=${encodeURIComponent(await getEventId())}`, { cache: "no-store" });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error);
        setCredits(body as CreditsResponse);
      } catch (err) {
        creditsRequested.current = false; // дараагийн нээлтэд дахин оролдоно
        setNotice(err instanceof Error && err.message && !/fingerprint|agent/i.test(err.message) ? err.message : IDENTIFY_ERROR);
      }
    })();
  }, [open, getEventId]);

  // "Stylist-аас асуух" товчоос ирсэн асуултыг оролтод тавина.
  useEffect(() => {
    if (!draft || appliedDraft.current === draft.nonce) return;
    appliedDraft.current = draft.nonce;
    setInput(draft.text.slice(0, MAX_CHAT_MESSAGE_CHARS));
  }, [draft]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, draft]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, notice]);

  const outOfCredits = credits?.left === 0;

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy || outOfCredits) return;
    setNotice(null);
    setInput("");
    setBusy(true);
    const userMsg: Message = { id: nextId.current++, role: "user", parts: [{ kind: "text", text }] };
    const replyId = nextId.current++;
    const history = [...messages, userMsg]
      .filter((m) => !m.failed && textOf(m))
      .slice(-MAX_CHAT_MESSAGES)
      .map((m) => ({ role: m.role, content: textOf(m).slice(0, MAX_CHAT_MESSAGE_CHARS) }));
    setMessages((prev) => [...prev, userMsg, { id: replyId, role: "assistant", parts: [] }]);
    const patch = (fn: (m: Message) => Message) => setMessages((prev) => prev.map((m) => (m.id === replyId ? fn(m) : m)));
    const drop = () => setMessages((prev) => prev.filter((m) => m.id !== replyId));

    try {
      let eventId: string;
      try {
        eventId = await getEventId();
      } catch {
        drop();
        setInput(text);
        return setNotice(IDENTIFY_ERROR);
      }
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history, eventId }),
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => null);
        drop();
        setInput(text);
        if (res.status === 429 && body?.left === 0) setCredits((c) => ({ left: 0, limit: c?.limit ?? 3 }));
        return setNotice(body?.error ?? "Алдаа гарлаа. Дахин оролдоно уу.");
      }
      const left = Number(res.headers.get("x-credits-left"));
      if (Number.isFinite(left)) setCredits((c) => ({ left, limit: c?.limit ?? 3 }));

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const handle = (event: StylistEvent) => {
        if (event.type === "text") {
          patch((m) => {
            const last = m.parts[m.parts.length - 1];
            const parts: Part[] = last?.kind === "text" ? [...m.parts.slice(0, -1), { kind: "text", text: last.text + event.delta }] : [...m.parts, { kind: "text", text: event.delta }];
            return { ...m, parts };
          });
        } else if (event.type === "products") {
          patch((m) => ({ ...m, parts: [...m.parts, { kind: "products", slugs: event.slugs }] }));
        } else if (event.type === "order") {
          patch((m) => ({ ...m, parts: [...m.parts, { kind: "order", order: event.order }] }));
        } else {
          // Серверийн алдаа: эрх буцаагдсан. Мессежийг оролтод буцаана.
          patch((m) => ({ ...m, failed: true, parts: [...m.parts, { kind: "text", text: event.message }] }));
          setCredits((c) => (c ? { ...c, left: Math.min(c.limit, c.left + 1) } : c));
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (line) handle(JSON.parse(line) as StylistEvent);
        }
      }
    } catch {
      patch((m) => ({ ...m, failed: true, parts: [...m.parts, { kind: "text", text: "Холболт тасарлаа. Дахин оролдоно уу." }] }));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  const close = () => setOpen(false);
  const empty = messages.length === 0;
  const lastReply = messages[messages.length - 1];
  const typing = busy && lastReply?.role === "assistant" && lastReply.parts.length === 0;

  return (
    <section
      role="dialog"
      aria-label="Stylist чат"
      aria-modal="false"
      hidden={!open}
      className="bg-background fixed inset-0 z-50 flex flex-col overflow-hidden shadow-2xl sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(40rem,calc(100dvh-3rem))] sm:w-[25rem] sm:rounded-2xl sm:border"
    >
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <span className="bg-secondary grid size-9 place-items-center rounded-full">
          <SparklesIcon className="text-caramel size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-lg leading-tight">Stylist</h2>
          <p className="text-muted-foreground text-xs" aria-live="polite" data-testid="stylist-credits">
            {credits ? `Өнөөдөр ${credits.left}/${credits.limit} үнэгүй мессеж үлдсэн` : "Үнэгүй мессеж шалгаж байна…"}
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Чатыг хаах" onClick={close}>
          <XIcon />
        </Button>
      </header>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4" role="log" aria-live="polite" aria-label="Яриа">
        {empty && (
          <div className="space-y-4">
            <p className="bg-secondary text-secondary-foreground max-w-[85%] rounded-2xl rounded-bl-md px-4 py-3 text-sm">
              Сайн байна уу! Би Maison-ы stylist. Бэлэг, өрөөнд тохирох эдлэл, хэмжээ өнгөний сонголт, захиалгынхаа талаар асуугаарай.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy || outOfCredits}
                  onClick={() => send(s)}
                  className="hover:bg-muted rounded-full border px-3.5 py-1.5 text-left text-xs transition-colors disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={cn("flex flex-col gap-2", m.role === "user" ? "items-end" : "items-start")}>
            {m.parts.map((part, i) =>
              part.kind === "text" ? (
                <p
                  key={i}
                  className={cn(
                    "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap",
                    m.role === "user" ? "bg-primary text-primary-foreground rounded-br-md" : "bg-secondary text-secondary-foreground rounded-bl-md",
                    m.failed && "text-destructive",
                  )}
                >
                  {part.text}
                </p>
              ) : part.kind === "products" ? (
                <div key={i} className="w-full space-y-2">
                  {part.slugs.map((slug) => (
                    <ChatProductCard key={slug} slug={slug} onNavigate={close} />
                  ))}
                </div>
              ) : (
                <div key={i} className="w-full">
                  <ChatOrderCard order={part.order} onNavigate={close} />
                </div>
              ),
            )}
          </div>
        ))}

        {typing && (
          <div className="bg-secondary flex w-fit items-center gap-1 rounded-2xl rounded-bl-md px-4 py-3.5" role="status" aria-label="Stylist бичиж байна">
            {[0, 150, 300].map((delay) => (
              <span key={delay} className="bg-muted-foreground/60 size-1.5 animate-bounce rounded-full" style={{ animationDelay: `${delay}ms` }} />
            ))}
          </div>
        )}

        {notice && (
          <p role="alert" className="text-destructive bg-destructive/5 rounded-xl px-3.5 py-2.5 text-sm">
            {notice}
          </p>
        )}
      </div>

      <form
        className="border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        {outOfCredits ? (
          <p className="text-muted-foreground px-1 py-2 text-center text-sm">Өнөөдрийн үнэгүй мессеж дууслаа. Маргааш дахин ирээрэй.</p>
        ) : (
          <div className="bg-card focus-within:ring-ring/50 flex items-end gap-2 rounded-2xl border p-1.5 focus-within:ring-3">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              maxLength={MAX_CHAT_MESSAGE_CHARS}
              rows={1}
              aria-label="Мессеж"
              placeholder="Асуултаа бичнэ үү…"
              className="placeholder:text-muted-foreground max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2.5 py-2 text-base outline-none sm:text-sm"
            />
            <Button type="submit" size="icon-lg" aria-label="Илгээх" disabled={busy || !input.trim()} className="rounded-full">
              <ArrowUpIcon />
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
