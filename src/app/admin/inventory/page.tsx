import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StockInput } from "@/components/admin/stock-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/session";
import { listInventory } from "@/server/admin";

export const metadata: Metadata = { title: "Нөөц" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function AdminInventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <h1 className="font-heading text-3xl font-medium tracking-tight">Нөөц</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Inventory searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const href = (q: string, low: boolean, page = 1) => {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (low) params.set("low", "1");
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/admin/inventory${query ? `?${query}` : ""}`;
};

async function Inventory({ searchParams }: { searchParams: PageProps<"/admin/inventory">["searchParams"] }) {
  await requireAdmin("/admin/inventory");
  const params = await searchParams;
  const q = first(params.q).slice(0, 80);
  const low = first(params.low) === "1";
  const page = Math.max(1, Math.min(10_000, Number.parseInt(first(params.page), 10) || 1));
  const { rows, total, pages } = await listInventory({ q, low, page });

  return (
    <>
      <form action="/admin/inventory" className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="stock-search">Хайх</Label>
          <Input id="stock-search" name="q" defaultValue={q} placeholder="Барааны нэр эсвэл SKU" />
        </div>
        <label className="flex h-8 items-center gap-2 text-sm">
          <input type="checkbox" name="low" value="1" defaultChecked={low} className="size-4" />
          Нөөц багыг л харуулах
        </label>
        <Button type="submit" className="rounded-full">
          Шүүх
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground bg-card rounded-2xl border p-8 text-center text-sm">Тохирох хувилбар олдсонгүй.</p>
      ) : (
        <div className="bg-card overflow-x-auto rounded-2xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Бараа</TableHead>
                <TableHead>Хувилбар</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Нөөц</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((v) => {
                const variant = [v.color, v.size].filter(Boolean).join(" / ") || "—";
                return (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium">
                      {v.productName}
                      {v.productStatus !== "active" && (
                        <Badge variant="outline" className="ml-2">
                          Идэвхгүй
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{variant}</TableCell>
                    <TableCell className="text-muted-foreground">{v.sku}</TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center gap-2">
                        {v.stock <= v.threshold && <Badge variant={v.stock === 0 ? "destructive" : "secondary"}>{v.stock === 0 ? "Дууссан" : "Бага"}</Badge>}
                        <StockInput variantId={v.id} stock={v.stock} label={`${v.productName} ${variant} нөөц`} />
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground">
          Нийт {total} хувилбар · {page}/{pages} хуудас. Талбараас гарахад хадгална.
        </p>
        <div className="flex gap-2">
          {page > 1 && (
            <Button variant="outline" size="sm" className="rounded-full" nativeButton={false} render={<Link href={href(q, low, page - 1)} />}>
              ← Өмнөх
            </Button>
          )}
          {page < pages && (
            <Button variant="outline" size="sm" className="rounded-full" nativeButton={false} render={<Link href={href(q, low, page + 1)} />}>
              Дараах →
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
