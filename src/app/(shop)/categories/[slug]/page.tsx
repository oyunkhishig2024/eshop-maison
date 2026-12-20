import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";
import { Skeleton } from "@/components/ui/skeleton";
import { getCatalog } from "@/server/catalog";

export async function generateStaticParams() {
  const slugs = (await getCatalog()).categories.map((c) => ({ slug: c.slug }));
  return slugs.length ? slugs : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = (await getCatalog()).categories.find((c) => c.slug === slug);
  return category
    ? {
        title: category.name,
        description: category.blurb,
        alternates: { canonical: `/categories/${category.slug}` },
        openGraph: { type: "website", title: category.name, description: category.blurb, url: `/categories/${category.slug}`, images: [{ url: category.image, alt: category.name }] },
      }
    : {};
}

export default function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-none" />}>
      <CategoryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CategoryContent({ params, searchParams }: Pick<PageProps<"/categories/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  const { categories } = await getCatalog();
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <Image src={category.image} alt="" fill preload sizes="100vw" className="-z-10 object-cover" />
        <div className="from-background/90 via-background/60 absolute inset-0 -z-10 bg-linear-to-r to-transparent" />
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
          <nav aria-label="Замчлал" className="text-muted-foreground text-xs">
            <Link href="/products" className="hover:text-foreground">
              Дэлгүүр
            </Link>{" "}
            / <span className="text-foreground">{category.name}</span>
          </nav>
          <h1 className="font-heading mt-4 text-4xl tracking-tight sm:text-5xl md:text-6xl">{category.name}</h1>
          <p className="text-muted-foreground mt-4 max-w-md">{category.blurb}</p>
          <nav className="mt-8 flex flex-wrap gap-2" aria-label="Бусад ангилал">
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`/categories/${c.slug}`}
                aria-current={c.slug === slug ? "page" : undefined}
                className="bg-background/70 hover:bg-background aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background rounded-full border px-4 py-1.5 text-sm backdrop-blur transition-colors"
              >
                {c.name}
              </Link>
            ))}
          </nav>
        </div>
      </section>
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <Suspense fallback={<ListingSkeleton />}>
          <ProductListing searchParams={searchParams} category={slug} />
        </Suspense>
      </div>
    </>
  );
}
