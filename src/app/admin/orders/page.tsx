import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrderStatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/session";
import { ORDER_TABS, type OrderTab } from "@/lib/order-state";
import { orderNumber } from "@/lib/orders";
import { cn, formatDateTime, formatMnt } from "@/lib/utils";
import { listOrders, todayUb } from "@/server/admin";

export const metadata: Metadata = { title: "Захиалга" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <h1 className="font-heading text-3xl font-medium tracking-tight">Захиалга</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const href = (tab: OrderTab, q: string, page = 1) => {
  const params = new URLSearchParams();
  if (tab !== "all") params.set("tab", tab);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/admin/orders${query ? `?${query}` : ""}`;
};

async function Orders({ searchParams }: { searchParams: PageProps<"/admin/orders">["searchParams"] }) {
  await requireAdmin("/admin/orders");
  const params = await searchParams;
  const tab = ORDER_TABS.find((t) => t.key === first(params.tab))?.key ?? "all";
  const q = first(params.q).slice(0, 80);
  const page = Math.max(1, Math.min(10_000, Number.parseInt(first(params.page), 10) || 1));
  const { rows, total, pages } = await listOrders({ tab, q, page });
  const today = todayUb();
  const monthStart = `${today.slice(0, 8)}01`;

  return (
    <>
      <nav aria-label="Төлөв" className="flex gap-1 overflow-x-auto pb-1">
        {ORDER_TABS.map((t) => (
          <Link key={t.key} href={href(t.key, q)} aria-current={t.key === tab ? "page" : undefined} className={cn("rounded-full px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors lg:px-3", t.key === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
            {t.label}
          </Link>
        ))}
      </nav>

      <form action="/admin/orders" className="flex flex-wrap items-end gap-2">
        {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="order-search">Хайх</Label>
          <Input id="order-search" name="q" defaultValue={q} placeholder="ORD-1001, и-мэйл, утас, нэр" />
        </div>
        <Button type="submit" className="rounded-full">
          Хайх
        </Button>
        {q && (
          <Button variant="ghost" className="rounded-full" nativeButton={false} render={<Link href={href(tab, "")} />}>
            Цэвэрлэх
          </Button>
        )}
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground bg-card rounded-2xl border p-8 text-center text-sm">{q ? "Хайлтад тохирох захиалга олдсонгүй." : "Энэ ангилалд захиалга алга."}</p>
      ) : (
        <div className="bg-card overflow-x-auto rounded-2xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Захиалга</TableHead>
                <TableHead>Огноо</TableHead>
                <TableHead>Хэрэглэгч</TableHead>
                <TableHead>Төлөв</TableHead>
                <TableHead className="text-right">Дүн</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">
                      {orderNumber(o.id)}
                    </Link>
                    {o.isTest && (
                      <Badge variant="outline" className="ml-2">
                        Туршилт
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">{formatDateTime(o.createdAt)}</TableCell>
                  <TableCell>
                    {o.name ?? "—"}
                    <span className="text-muted-foreground block text-xs">{o.email}</span>
                  </TableCell>
                  <TableCell className="space-x-1">
                    <OrderStatusBadge status={o.status} />
                    {o.needsRefund && <Badge variant="destructive">Буцаах</Badge>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMnt(o.totalMnt)}
                    {o.refundedMnt > 0 && <span className="text-muted-foreground block text-xs">−{formatMnt(o.refundedMnt)}</span>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground">
          Нийт {total} · {page}/{pages} хуудас
        </p>
        <div className="flex gap-2">
          {page > 1 && (
            <Button variant="outline" size="sm" className="rounded-full" nativeButton={false} render={<Link href={href(tab, q, page - 1)} />}>
              ← Өмнөх
            </Button>
          )}
          {page < pages && (
            <Button variant="outline" size="sm" className="rounded-full" nativeButton={false} render={<Link href={href(tab, q, page + 1)} />}>
              Дараах →
            </Button>
          )}
        </div>
      </div>

      <form action="/api/admin/export" method="get" className="bg-card flex flex-wrap items-end gap-3 rounded-2xl border p-5">
        <div className="w-full">
          <h2 className="font-heading text-xl">Тулгалтын CSV</h2>
          <p className="text-muted-foreground text-sm">Улаанбаатарын огноогоор. Туршилтын захиалга орохгүй. QPay шимтгэл нь 2%-ийн тооцоо тул банкны тайлангаар баталгаажуулна.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="export-kind">Төрөл</Label>
          <select id="export-kind" name="kind" className="border-input bg-background h-8 rounded-lg border px-2 text-sm">
            <option value="orders">Захиалга</option>
            <option value="refunds">Буцаалт</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="export-from">Эхлэх</Label>
          <Input id="export-from" type="date" name="from" defaultValue={monthStart} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="export-to">Дуусах</Label>
          <Input id="export-to" type="date" name="to" defaultValue={today} required />
        </div>
        <Button type="submit" className="rounded-full">
          CSV татах
        </Button>
      </form>
    </>
  );
}
