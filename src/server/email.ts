import "server-only";
import { render } from "@react-email/components";
import { eq, inArray, sql } from "drizzle-orm";
import { after } from "next/server";
import { Resend } from "resend";
import { db } from "@/db";
import * as s from "@/db/schema";
import type { EmailKind } from "@/db/schema";
import { env } from "@/lib/env";
import { isReservedAddress, isTransientEmailError, MAX_EMAIL_ATTEMPTS } from "@/lib/email-rules";
import { buildEmail } from "./email-content";

// И-мэйл outbox. Бизнесийн өөрчлөлттэй ИЖИЛ transaction-д `pending` мөр бичнэ (enqueueEmail), үүний дараа
// илгээгч (after, cron) нэг удаа илгээж, бодит үр дүнг нь email_log-д тэмдэглэнэ.
//  - (kind, ref) давтагдахгүй: callback, polling, cron зэрэг ирсэн ч нэг и-мэйл.
//  - Илгээх явцад процесс унавал `sending` мөрийг 10 минутын дараа дахин авна; Resend-ийн Idempotency-Key
//    ижил тул давхар илгээгдэхгүй (Resend 24 цаг хадгална).
//  - "sent" нь зөвхөн Resend хүлээн авсан гэсэн үг. Тохируулаагүй, туршилтын хаяг бол "skipped".

type Executor = Pick<typeof db, "insert">;

export type Mail = { to: string; subject: string; html: string; text: string };
export type MailResult = { ok: true; id?: string } | { ok: false; error: string; transient: boolean };
export type Transport = (mail: Mail, idempotencyKey: string) => Promise<MailResult>;

export async function enqueueEmail(exec: Executor, email: { kind: EmailKind; ref: string; orderId?: number | null }) {
  await exec.insert(s.emailLog).values({ kind: email.kind, ref: email.ref, orderId: email.orderId ?? null }).onConflictDoNothing();
}

/** RESEND_API_KEY, EMAIL_FROM тохируулаагүй бол null (хөгжүүлэлт). Production-д env шалгалт заавал байлгана. */
export function resendTransport(): Transport | null {
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;
  if (!apiKey || !from) return null;
  const client = new Resend(apiKey);
  return async (mail, idempotencyKey) => {
    try {
      const { data, error } = await client.emails.send({ from, to: mail.to, subject: mail.subject, html: mail.html, text: mail.text }, { idempotencyKey });
      if (error) return { ok: false, error: `${error.name}: ${error.message}`.slice(0, 300), transient: isTransientEmailError(error.name) };
      return { ok: true, id: data?.id };
    } catch (err) {
      // Сүлжээний тасалдал гэх мэт: дахин оролдоно.
      return { ok: false, error: `network: ${(err as Error).message}`.slice(0, 300), transient: true };
    }
  };
}

type Claimed = { id: number; kind: EmailKind; ref: string; order_id: number | null; attempts: number };
type Settle = { status: s.EmailStatus; error?: string | null; providerId?: string | null; toEmail?: string | null };

const settle = (id: number, { status, error = null, providerId = null, toEmail = null }: Settle) =>
  db
    .update(s.emailLog)
    .set({ status, error, providerId, toEmail, claimedAt: null, sentAt: status === "sent" ? new Date() : null, updatedAt: new Date() })
    .where(eq(s.emailLog.id, id));

async function deliver(row: Claimed, transport: Transport | null, adminTo: string | undefined) {
  const content = await buildEmail({ kind: row.kind, ref: row.ref, orderId: row.order_id });
  if (!content) return settle(row.id, { status: "skipped", error: "Илгээх шаардлагагүй (захиалга устсан эсвэл нөхцөл өөрчлөгдсөн)" });
  const to = content.to === "admin" ? adminTo : content.recipient;
  if (!to) return settle(row.id, { status: "skipped", error: "ADMIN_ALERT_EMAIL тохируулаагүй" });
  if (isReservedAddress(to)) return settle(row.id, { status: "skipped", toEmail: to, error: "Туршилтын хаяг (example.com гэх мэт): илгээхгүй" });
  if (!transport) return settle(row.id, { status: "skipped", toEmail: to, error: "RESEND_API_KEY, EMAIL_FROM тохируулаагүй" });

  const [html, text] = await Promise.all([render(content.element), render(content.element, { plainText: true })]);
  const result = await transport({ to, subject: content.subject, html, text }, `${row.kind}:${row.ref}`);
  if (result.ok) return settle(row.id, { status: "sent", toEmail: to, providerId: result.id });
  // Түр алдаа бол дахин оролдоно (дээд хязгаартай); бусад нь админд харагдана.
  const retry = result.transient && row.attempts < MAX_EMAIL_ATTEMPTS;
  console.error(`[email] ${row.kind} ${row.ref} ${retry ? "will retry" : "failed"}: ${result.error}`);
  return settle(row.id, { status: retry ? "pending" : "failed", toEmail: to, error: result.error });
}

/** Хүлээгдэж буй и-мэйлүүдийг илгээнэ. Зэрэг ажиллах хоёр илгээгч нэг мөрийг авахгүй (SKIP LOCKED). */
export async function flushEmails({ transport = resendTransport(), adminTo = env.ADMIN_ALERT_EMAIL, limit = 25 }: { transport?: Transport | null; adminTo?: string; limit?: number } = {}) {
  const claimed = await db.execute<Claimed>(sql`
    update email_log set status = 'sending', claimed_at = now(), attempts = attempts + 1, updated_at = now()
    where id in (
      select id from email_log
      where status = 'pending' or (status = 'sending' and claimed_at < now() - interval '10 minutes')
      order by id limit ${limit} for update skip locked)
    returning id, kind, ref, order_id, attempts`);
  const counts = { sent: 0, skipped: 0, failed: 0, retry: 0 };
  for (const row of claimed.rows) {
    try {
      await deliver(row, transport, adminTo);
    } catch (err) {
      // Агуулга бэлдэх, DB-ийн алдаа: мөрийг хэвээр нь (sending) үлдээж, 10 минутын дараа дахин авна.
      console.error(`[email] ${row.kind} ${row.ref} crashed: ${(err as Error).message}`);
    }
  }
  const ids = claimed.rows.map((r) => r.id);
  const settled = ids.length ? await db.select({ status: s.emailLog.status }).from(s.emailLog).where(inArray(s.emailLog.id, ids)) : [];
  for (const { status } of settled) {
    if (status === "sent") counts.sent++;
    else if (status === "skipped") counts.skipped++;
    else if (status === "failed") counts.failed++;
    else counts.retry++;
  }
  return counts;
}

/** Хариуг хүлээлгэхгүйгээр илгээнэ. Хүсэлтийн гадна (тест, script) бол чимээгүй өнгөрнө: cron барьж авна. */
export function kickEmails() {
  try {
    after(() => flushEmails().catch((err) => console.error(`[email] flush failed: ${(err as Error).message}`)));
  } catch {
    // request scope алга
  }
}

/** Админ: баталгаажуулах и-мэйлийг дахин илгээнэ (шинэ мөр: өмнөх нь түүхэнд үлдэнэ). Төлөгдөөгүй захиалгад үгүй. */
export async function resendConfirmation(orderId: number): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const [paid] = await db.select({ id: s.orderEvents.id }).from(s.orderEvents).where(sql`${s.orderEvents.orderId} = ${orderId} and ${s.orderEvents.status} = 'paid'`).limit(1);
  if (!paid) return { ok: false, error: "Төлбөр ороогүй захиалгад баталгаажуулах и-мэйл илгээхгүй." };
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.emailLog).where(sql`${s.emailLog.orderId} = ${orderId} and ${s.emailLog.kind} = 'confirmation'`);
  const [row] = await db.insert(s.emailLog).values({ kind: "confirmation", ref: `order:${orderId}:r${n}`, orderId }).onConflictDoNothing().returning({ id: s.emailLog.id });
  return row ? { ok: true, id: row.id } : { ok: false, error: "Дахин оролдоно уу." };
}

/** Админ: амжилтгүй эсвэл алгассан и-мэйлийг дахин оролдоно. */
export async function retryEmail(id: number): Promise<boolean> {
  const updated = await db
    .update(s.emailLog)
    .set({ status: "pending", attempts: 0, error: null, updatedAt: new Date() })
    .where(sql`${s.emailLog.id} = ${id} and ${s.emailLog.status} in ('failed', 'skipped')`)
    .returning({ id: s.emailLog.id });
  return updated.length > 0;
}

export async function emailRow(id: number) {
  const [row] = await db.select().from(s.emailLog).where(eq(s.emailLog.id, id));
  return row;
}

export const emailsOfOrder = (orderId: number) => db.select().from(s.emailLog).where(eq(s.emailLog.orderId, orderId)).orderBy(s.emailLog.id);
