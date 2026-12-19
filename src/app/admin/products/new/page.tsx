import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductEditor } from "@/components/admin/product-editor";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth/session";
import { showMockContent } from "@/lib/mock-content";
import { listCategoryOptions } from "@/server/products-admin";

export const metadata: Metadata = { title: "Шинэ бараа" };

export default function NewProductPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <Link href="/admin/products" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
        ← Бараа
      </Link>
      <h1 className="font-heading text-3xl font-medium tracking-tight">Шинэ бараа</h1>
      <Suspense fallback={<Skeleton className="h-[40rem] w-full rounded-2xl" />}>
        <Editor />
      </Suspense>
    </main>
  );
}

async function Editor() {
  await requireAdmin("/admin/products/new");
  const categories = await listCategoryOptions();
  return (
    <ProductEditor
      categories={categories}
      canDraft={showMockContent}
      initial={{ name: "", slug: "", description: "", highlights: [], categoryId: null, brand: "Maison", tags: [], specs: [], colors: [], status: "draft", seoTitle: "", seoDescription: "", media: [], variants: [] }}
    />
  );
}
