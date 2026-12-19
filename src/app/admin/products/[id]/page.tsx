import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductEditor } from "@/components/admin/product-editor";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth/session";
import { showMockContent } from "@/lib/mock-content";
import { getAdminProduct, listCategoryOptions } from "@/server/products-admin";

export const metadata: Metadata = { title: "Бараа засах" };

export default function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <Link href="/admin/products" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
        ← Бараа
      </Link>
      <Suspense fallback={<Skeleton className="h-[40rem] w-full rounded-2xl" />}>
        <Editor params={params} />
      </Suspense>
    </main>
  );
}

async function Editor({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/products/${encodeURIComponent(id)}`);
  const [data, categories] = await Promise.all([getAdminProduct(id), listCategoryOptions()]);
  if (!data) notFound();
  const { product: p, variants, media } = data;
  return (
    <>
      <h1 className="font-heading text-3xl font-medium tracking-tight">{p.name}</h1>
      <ProductEditor
        categories={categories}
        canDraft={showMockContent}
        initial={{
          id: p.id,
          version: p.updatedAt.toISOString(),
          name: p.name,
          slug: p.slug,
          description: p.description,
          highlights: p.highlights,
          categoryId: p.categoryId,
          brand: p.brand,
          tags: p.tags,
          specs: p.specs,
          colors: p.colors,
          status: p.status,
          seoTitle: p.seoTitle ?? "",
          seoDescription: p.seoDescription ?? "",
          media: media.map((m) => ({ type: m.type, url: m.url, alt: m.alt })),
          variants: variants.map((v) => ({ id: v.id, sku: v.sku, color: v.color, size: v.size, priceMnt: v.priceMnt, compareAtMnt: v.compareAtMnt, stock: v.stock, lowStockThreshold: v.lowStockThreshold })),
        }}
      />
    </>
  );
}
