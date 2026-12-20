import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";

// Шүүлтүүр, эрэмбэтэй URL-ууд нэг хуудас гэж тооцогдоно.
export const metadata: Metadata = { title: "Бүх бараа", description: "Тавилга, керамик, нэхмэл эдлэл, ноосон хувцас.", alternates: { canonical: "/products" } };

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      <Suspense fallback={<ListingSkeleton />}>
        <ProductListing searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
