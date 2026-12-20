import type { Metadata } from "next";
import { CompareView } from "@/components/shop/compare";
import { showMockContent } from "@/lib/mock-content";

export const metadata: Metadata = { title: "Харьцуулах", robots: { index: false } };

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="text-muted-foreground text-xs tracking-[0.25em] uppercase">Зэрэгцүүлэн</p>
      <h1 className="font-heading mt-3 mb-10 text-4xl tracking-tight sm:text-5xl">Бараа харьцуулах</h1>
      <CompareView showSummary={showMockContent} />
    </div>
  );
}
