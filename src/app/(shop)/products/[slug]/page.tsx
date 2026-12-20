import { BadgeCheckIcon, SparklesIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductCard, Stars } from "@/components/shop/product-card";
import { ProductHero } from "@/components/shop/product-detail";
import { SectionHeading } from "@/components/shop/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { JsonLd } from "@/components/shop/json-ld";
import { productJsonLd } from "@/lib/seo";
import { showMockContent } from "@/lib/mock-content";
import { formatDate } from "@/lib/utils";
import { getCatalog, getProduct, getProductReviews } from "@/server/catalog";

export async function generateStaticParams() {
  const slugs = (await getCatalog()).products.map((p) => ({ slug: p.slug }));
  // Cache Components хоосон жагсаалт хүлээж авдаггүй (бараагүй шинэ дэлгүүр): placeholder нь notFound болно.
  return slugs.length ? slugs : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return {};
  const title = product.seoTitle || product.name;
  const description = product.seoDescription || product.description;
  return {
    title,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: { type: "website", title, description, url: `/products/${product.slug}`, images: [{ url: product.image, alt: product.name }] },
    twitter: { card: "summary_large_image", title, description, images: [product.image] },
  };
}

// params-ийг <Suspense> дотор уншина: шилжилт шууд харагдана, мэдэгдэж буй slug-ууд prerender хийгдэнэ.
export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      <Skeleton className="aspect-4/5 rounded-2xl" />
      <div className="space-y-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-24" />
      </div>
    </div>
  );
}

async function ProductContent({ params }: { params: PageProps<"/products/[slug]">["params"] }) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const [{ products }, { reviews, breakdown }] = await Promise.all([getCatalog(), getProductReviews(product.id)]);

  const related = [...products.filter((p) => p.category === product.category), ...products]
    .filter((p, i, all) => p.slug !== product.slug && all.indexOf(p) === i)
    .slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <JsonLd data={productJsonLd(product, reviews.length > 0)} />
      <nav aria-label="Замчлал" className="text-muted-foreground mb-8 text-xs">
        <Link href="/products" className="hover:text-foreground">
          Дэлгүүр
        </Link>
        {" / "}
        <Link href={`/categories/${product.category}`} className="hover:text-foreground">
          {product.categoryName}
        </Link>
        {" / "}
        <span className="text-foreground">{product.name}</span>
      </nav>

      <ProductHero key={product.slug} product={product} />

      <section id="reviews" className="mt-28 scroll-mt-28">
        <SectionHeading eyebrow="Сэтгэгдэл" title="Худалдан авагчид юу хэлдэг вэ" />
        <div className="mt-10 grid gap-12 lg:grid-cols-[20rem_1fr] lg:gap-20">
          <div className="space-y-8">
            {reviews.length > 0 && (
              <>
                <div>
                  <p className="font-heading text-6xl">{product.rating}</p>
                  <Stars rating={product.rating} className="mt-2 [&_svg]:size-4" />
                  <p className="text-muted-foreground mt-2 text-sm">{product.reviewCount} сэтгэгдэлд үндэслэв</p>
                </div>
                <ul className="space-y-2 text-sm">
                  {breakdown.map((pct, i) => (
                    <li key={i} className="flex items-center gap-3">
                      <span className="text-muted-foreground w-3">{5 - i}</span>
                      <span className="bg-secondary h-1.5 flex-1 overflow-hidden rounded-full">
                        <span className="bg-caramel block h-full rounded-full" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-muted-foreground w-9 text-right tabular-nums">{pct}%</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {showMockContent && reviews.length > 0 && (
              <div className="bg-secondary rounded-2xl p-5">
                <p className="flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
                  <SparklesIcon className="text-caramel size-4" /> Сэтгэгдлийн дүгнэлт
                </p>
                <p className="mt-3 text-sm leading-relaxed">Худалдан авагчид хийц чанарыг нь магтаж, зургаас илүү гоё харагддаг гэжээ. Зарим нь хүргэлт бодсоноос удсаныг дурдсан.</p>
                <p className="text-muted-foreground mt-4 text-[0.7rem]">Жишээ текст (зөвхөн хөгжүүлэлтэд харагдана)</p>
              </div>
            )}
          </div>

          <ul className="divide-y border-y">
            {reviews.length === 0 && <li className="text-muted-foreground py-10 text-sm">Одоогоор сэтгэгдэл алга. Бараагаа хүлээн авсан худалдан авагч сэтгэгдэл үлдээх боломжтой.</li>}
            {reviews.map((r) => (
              <li key={r.id} className="grid gap-3 py-7 sm:grid-cols-[10rem_1fr] sm:gap-8">
                <div className="text-sm">
                  <p className="font-medium">{r.name}</p>
                  <p className="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
                    <BadgeCheckIcon className="size-3.5" /> Худалдан авсан
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">{formatDate(r.date)}</p>
                </div>
                <div>
                  <Stars rating={r.rating} />
                  <p className="mt-3 font-medium">{r.title}</p>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{r.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-28">
        <SectionHeading eyebrow="Танд таалагдаж магадгүй" title="Хамт зохих эдлэл" href={`/categories/${product.category}`} cta={product.categoryName} />
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
          {related.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}
