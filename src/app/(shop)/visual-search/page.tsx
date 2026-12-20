import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VisualSearch } from "@/components/shop/visual-search";
import { showMockContent } from "@/lib/mock-content";

export const metadata: Metadata = { title: "Зургаар хайх", robots: { index: false } };

export default function VisualSearchPage() {
  // Бодит зураг таних биш, жишээ: production-д байхгүй.
  if (!showMockContent) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 md:py-16">
      <VisualSearch />
    </div>
  );
}
