import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrderStatusBadge } from "@/components/admin/status-badge";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { TestPayment } from "@/components/admin/test-payment";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth/session";
import { orderNumber } from "@/lib/orders";
import { formatDateTime, formatMnt } from "@/lib/utils";
import { getDashboard } from "@/server/admin";

export const metadata: Metadata = { title: "Самбар" };

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <h1 className="font-heading text-3xl font-medium tracking-tight">Самбар</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

function Delta({ current, previous }: { current: number; previous: number }) {
  if (!previous) return <span className="text-muted-foreground text-xs">Өмнөх 30 хоногт өгөгдөл алга</span>;
  const pct = Math.round(((current - previous) / previous) * 100);
  return (
    <span className="text-muted-foreground text-xs">
      <span className={pct < 0 ? "text-destructive font-medium" : "font-medium text-emerald-700"}>
        {pct > 0 ? "+" : ""}
        {pct}%
      </span>{" "}
      өмнөх 30 хоногоос
    </span>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="bg-card space-y-1 rounded-2xl border p-5">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="font-heading text-2xl tabular-nums xl:text-3xl">{value}</p>
      {children}
    </div>
  );
}

async function Dashboard() {
  const admin = await requireAdmin("/admin");
  const d = await getDashboard();
  return (
    <>
      <p className="text-muted-foreground -mt-4 text-sm">Сайн байна уу, {admin.name}. Сүүлийн 30 хоногийн тоо. Туршилтын захиалга орохгүй.</p>

      {d.issues.length > 0 && (
        <section aria-labelledby="issues-title" className="rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-700 dark:bg-amber-950/30">
          <h2 id="issues-title" className="font-heading text-xl">
            Анхаарах зүйл ({d.issues.length})
          </h2>
          <ul className="mt-3 divide-y text-sm">
            {d.issues.map((issue, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <span>
                  <span className="font-medium">{issue.title}</span>
                  <span className="text-muted-foreground block">{issue.detail}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-muted-foreground text-xs">{formatDateTime(issue.at)}</span>
                  {issue.orderId && (
                    <Link href={`/admin/orders/${issue.orderId}`} className="underline underline-offset-4">
                      Нээх
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Орлого" value={formatMnt(d.current.revenue)}>
          <Delta current={d.current.revenue} previous={d.previous.revenue} />
        </Stat>
        <Stat label="Захиалга" value={String(d.current.orders)}>
          <Delta current={d.current.orders} previous={d.previous.orders} />
        </Stat>
        <Stat label="Дундаж захиалга" value={formatMnt(d.aov.current)}>
          <Delta current={d.aov.current} previous={d.aov.previous} />
        </Stat>
        <Stat label="Нөөц бага" value={String(d.lowCount)}>
          <Link href="/admin/inventory?low=1" className="text-muted-foreground text-xs underline underline-offset-4">
            Жагсаалт харах
          </Link>
        </Stat>
      </div>

      <RevenueChart series={d.series} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="bg-card rounded-2xl border p-5" aria-labelledby="top-title">
          <h2 id="top-title" className="font-heading text-xl">
            Шилдэг 5 бараа
          </h2>
          {d.top.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">Сүүлийн 30 хоногт борлуулалт алга.</p>
          ) : (
            <ol className="mt-3 divide-y text-sm">
              {d.top.map((p, i) => (
                <li key={p.name} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0 flex-1 truncate">
                    {i + 1}. {p.name}
                  </span>
                  <span className="text-muted-foreground shrink-0 whitespace-nowrap tabular-nums">
                    {p.units} ш · {formatMnt(p.revenue)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="bg-card rounded-2xl border p-5" aria-labelledby="latest-title">
          <div className="flex items-baseline justify-between">
            <h2 id="latest-title" className="font-heading text-xl">
              Сүүлийн захиалга
            </h2>
            <Link href="/admin/orders" className="text-muted-foreground text-sm underline underline-offset-4">
              Бүгд
            </Link>
          </div>
          {d.latest.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">Захиалга алга.</p>
          ) : (
            <ul className="mt-3 divide-y text-sm">
              {d.latest.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="hover:bg-muted/50 -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2">
                    <span className="min-w-0">
                      <span className="font-medium">{orderNumber(o.id)}</span>
                      <span className="text-muted-foreground block truncate">
                        {o.name ?? "—"} · {formatDateTime(o.createdAt)}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums">{formatMnt(o.totalMnt)}</span>
                      <OrderStatusBadge status={o.status} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="bg-card rounded-2xl border p-5" aria-labelledby="low-title">
        <h2 id="low-title" className="font-heading text-xl">
          Нөөц бага
        </h2>
        {d.low.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">Нөөц бага бараа алга.</p>
        ) : (
          <ul className="mt-3 divide-y text-sm">
            {d.low.map((v) => (
              <li key={v.id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0 truncate">
                  {v.name}
                  <span className="text-muted-foreground"> · {[v.color, v.size].filter(Boolean).join(" / ") || v.sku}</span>
                </span>
                <span className={v.stock === 0 ? "text-destructive font-medium" : "font-medium"}>{v.stock === 0 ? "Дууссан" : `${v.stock} ш үлдсэн`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <TestPayment />
    </>
  );
}
