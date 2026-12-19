import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PRODUCT_STATUSES, type ProductStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { cn, formatMnt } from "@/lib/utils";
import { listAdminProducts } from "@/server/products-admin";

export const metadata: Metadata = { title: "Бараа" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const STATUS_TABS: { key: ProductStatus | "all"; label: string }[] = [
  { key: "all", label: "Бүгд" },
  { key: "active", label: "Нийтлэгдсэн" },
  { key: "draft", label: "Ноорог" },
  { key: "archived", label: "Архивласан" },
];

export default function AdminProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-medium tracking-tight">Бараа</h1>
        <Button className="rounded-full" nativeButton={false} render={<Link href="/admin/products/new" />}>
          Шинэ бараа
        </Button>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Products searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const href = (status: string, q: string, page = 1) => {
  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/admin/products${query ? `?${query}` : ""}`;
};

async function Products({ searchParams }: { searchParams: PageProps<"/admin/products">["searchParams"] }) {
  await requireAdmin("/admin/products");
  const params = await searchParams;
  const status = (PRODUCT_STATUSES as readonly string[]).includes(first(params.status)) ? (first(params.status) as ProductStatus) : "all";
  const q = first(params.q).slice(0, 80);
  const page = Math.max(1, Math.min(10_000, Number.parseInt(first(params.page), 10) || 1));
  const { rows, total, pages } = await listAdminProducts({ q, status, page });

  return (
    <>
      <nav aria-label="Төлөв" className="flex gap-1 overflow-x-auto pb-1">
        {STATUS_TABS.map((t) => (
          <Link key={t.key} href={href(t.key, q)} aria-current={t.key === status ? "page" : undefined} className={cn("rounded-full px-3 py-1.5 text-sm whitespace-nowrap transition-colors", t.key === status ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
            {t.label}
          </Link>
        ))}
      </nav>

      <form action="/admin/products" className="flex flex-wrap items-end gap-2">
        {status !== "all" && <input type="hidden" name="status" value={status} />}
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="product-search">Хайх</Label>
          <Input id="product-search" name="q" defaultValue={q} placeholder="Нэр, slug эсвэл SKU" />
        </div>
        <Button type="submit" className="rounded-full">
          Хайх
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground bg-card rounded-2xl border p-8 text-center text-sm">{q ? "Хайлтад тохирох бараа олдсонгүй." : "Бараа алга."}</p>
      ) : (
        <div className="bg-card overflow-x-auto rounded-2xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Бараа</TableHead>
                <TableHead>Ангилал</TableHead>
                <TableHead>Төлөв</TableHead>
                <TableHead className="text-right">Хувилбар</TableHead>
                <TableHead className="text-right">Нөөц</TableHead>
                <TableHead className="text-right">Үнэ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3 font-medium underline-offset-4 hover:underline">
                      <span className="bg-muted relative size-10 shrink-0 overflow-hidden rounded-lg">{p.image && <Image src={p.image} alt="" fill sizes="40px" className="object-cover" />}</span>
                      <span>
                        {p.name}
                        <span className="text-muted-foreground block text-xs font-normal">{p.slug}</span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell>{p.category}</TableCell>
                  <TableCell>
                    <Badge variant={p.status === "active" ? "default" : "secondary"}>{STATUS_TABS.find((t) => t.key === p.status)?.label}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p.variants}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.stock}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.minPrice ? formatMnt(p.minPrice) : "—"}</TableCell>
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
            <Button variant="outline" size="sm" className="rounded-full" nativeButton={false} render={<Link href={href(status, q, page - 1)} />}>
              ← Өмнөх
            </Button>
          )}
          {page < pages && (
            <Button variant="outline" size="sm" className="rounded-full" nativeButton={false} render={<Link href={href(status, q, page + 1)} />}>
              Дараах →
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
