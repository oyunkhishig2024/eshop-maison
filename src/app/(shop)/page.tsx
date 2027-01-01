import { ArrowRightIcon, SmartphoneIcon, StarIcon, TruckIcon, ZapIcon, GiftIcon } from "lucide-react";
import { Geist, Literata } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { JsonLd } from "@/components/shop/json-ld";
import { HeroScroll } from "@/components/shop/hero-scroll";
import { ProductCard } from "@/components/shop/product-card";
import { Eyebrow, SectionHeading } from "@/components/shop/section-heading";
import { AskStylistButton } from "@/components/stylist/ask-stylist";
import { buttonVariants } from "@/components/ui/button";
import { EXPRESS_SHIPPING_MNT, FREE_SHIPPING_MNT, GIFTS_UNDER_MNT } from "@/lib/constants";
import { showMockContent } from "@/lib/mock-content";
import { GIFTS_HREF } from "@/lib/nav";
import { organizationJsonLd } from "@/lib/seo";
import { cn, formatMnt } from "@/lib/utils";
import { getCatalog } from "@/server/catalog";
import { stylistMode } from "@/server/stylist-mode";

// Зөвхөн hero хэсэг Montserrat-аас өмнөх фонтоо хэрэглэнэ. Энд зарласан тул зөвхөн нүүр хуудсанд preload хийгдэнэ.
const heroSans = Geist({ variable: "--font-hero-sans-src", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const heroSerif = Literata({ variable: "--font-hero-heading-src", subsets: ["latin", "cyrillic", "cyrillic-ext"], style: ["normal", "italic"], axes: ["opsz"] });
const heroFonts = `${heroSans.variable} ${heroSerif.variable} font-hero`;

const PERKS = [
  { icon: TruckIcon, title: "Үнэгүй хүргэлт", text: `${formatMnt(FREE_SHIPPING_MNT)}-өөс дээш захиалгад` },
  { icon: ZapIcon, title: "Шуурхай хүргэлт", text: `Тэр өдөртөө эсвэл маргааш, ${formatMnt(EXPRESS_SHIPPING_MNT)}` },
  { icon: SmartphoneIcon, title: "QPay төлбөр", text: "Банкны апп-аараа QR уншуулна" },
  { icon: GiftIcon, title: "Бэлгийн санаа", text: `${formatMnt(GIFTS_UNDER_MNT)} хүртэлх эдлэл` },
];

// Зохиомол сэтгэгдэл: зөвхөн хөгжүүлэлтэд харагдана (showMockContent).
const TESTIMONIALS = [
  { name: "Номин Б.", product: "Элсэн манхан керамик ваар", quote: "Зургаас илүү гоё байна лээ. Паалангийн цэгэн хээ өглөөний гэрэлд их сайхан харагддаг." },
  { name: "Тэмүүлэн Г.", product: "Нугалаастай маалинган ширээний гэрэл", quote: "Уншлагын гэрэл хайж байгаад эндээс олсон. Савлагаа нь их нямбай байсан." },
  { name: "Сарнай Э.", product: "Меринос ноосон цамц", quote: "Миний хамгийн зөөлөн цамц. Нэг долоо хоногийн дараа хоёр дахийг нь захиалсан." },
];

export default async function Home() {
  const { products, categories } = await getCatalog();
  const featured = products.slice(0, 4);
  const giftSample = products.find((p) => p.priceMnt <= GIFTS_UNDER_MNT && p.stock > 0);
  const hero = products.find((p) => p.slug === "pleated-linen-table-lamp") ?? products[0]; // hero зураг дээрх гэрэл
  return (
    <div className="space-y-24 md:space-y-32">
      <JsonLd data={organizationJsonLd()} />
      <div>
        <HeroScroll src="/videos/hero-day-night.mp4" poster="/videos/hero-day-night-poster.jpg">
          <div className={cn(heroFonts, "group-data-night/hero:text-background relative mx-auto flex w-full max-w-7xl items-start px-4 pt-32 transition-colors duration-700 sm:px-6 md:items-center md:pt-18")}>
            <div className="max-w-xl space-y-8">
              <Eyebrow className="text-current opacity-75">Өвлийн цуглуулга · 2026</Eyebrow>
              <h1 className="font-hero-heading text-5xl leading-[1.08] font-medium tracking-tight text-balance sm:text-6xl">
                <em className="text-caramel font-normal">Өдөр бүр</em> амьдралд зориулсан эдлэл.
              </h1>
              <p className="max-w-md text-lg text-pretty opacity-75">Тавилга, керамик, нэхмэл эдлэл, ноосон хувцас. Удаан эдлэхээр нягт сонгосон.</p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/products"
                  className={cn(buttonVariants({ size: "lg" }), "group-data-night/hero:bg-background group-data-night/hero:text-foreground h-12 rounded-full px-7 transition-colors duration-700")}
                >
                  Бүх бараа үзэх <ArrowRightIcon data-icon="inline-end" />
                </Link>
                <Link href={GIFTS_HREF} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "bg-background/70 text-foreground h-12 rounded-full px-6 backdrop-blur")}>
                  Бэлгийн санаа
                </Link>
              </div>
            </div>
          </div>

          {hero && (
            <div className={cn(heroFonts, "absolute inset-x-0 bottom-24 hidden lg:block")}>
              <div className="mx-auto flex max-w-7xl justify-end px-6">
                <Link href={`/products/${hero.slug}`} className="bg-card/90 shadow-primary/10 flex items-center gap-3 rounded-2xl p-2 pr-4 shadow-lg backdrop-blur transition-transform hover:-translate-y-0.5">
                  <span className="bg-muted relative size-14 overflow-hidden rounded-xl">
                    <Image src={hero.image} alt="" fill sizes="56px" className="object-cover" />
                  </span>
                  <span className="text-sm">
                    <span className="text-muted-foreground block text-[0.65rem] tracking-[0.2em] uppercase">Энэ өрөөнд</span>
                    <span className="block font-medium">{hero.name}</span>
                    <span className="text-muted-foreground">{formatMnt(hero.priceMnt)}</span>
                  </span>
                  <ArrowRightIcon className="ml-2 size-4" />
                </Link>
              </div>
            </div>
          )}
        </HeroScroll>

        {/* gap-px + bg-border нь бүх дэлгэц дээр хуваагч зураас зурна */}
        <section className="relative mx-auto -mt-12 max-w-7xl px-4 sm:px-6">
          <ul className="bg-border shadow-primary/5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border shadow-xl md:grid-cols-4">
            {PERKS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="bg-card flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:gap-4 md:p-6">
                <span className="bg-secondary grid size-11 shrink-0 place-items-center rounded-full">
                  <Icon className="size-5" strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="text-muted-foreground block text-xs">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Ангилал" title="Ангиллаар үзэх" href="/products" cta="Бүгд" />
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c) => (
            <Link key={c.slug} href={`/categories/${c.slug}`} className="group">
              <div className="bg-muted relative aspect-square overflow-hidden rounded-xl">
                <Image src={c.image} alt="" fill sizes="(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
              </div>
              <p className="mt-3 font-medium">{c.name}</p>
              <p className="text-muted-foreground text-xs">{c.count} бараа</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Сонголт" title="Онцлох бараа" href="/products" cta="Бүх бараа" />
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
          {featured.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="bg-secondary grid overflow-hidden rounded-3xl md:grid-cols-2">
          <div className="flex flex-col items-start justify-center gap-6 p-8 sm:p-12 lg:p-16">
            <Eyebrow>Бэлэг</Eyebrow>
            <h2 className="font-heading text-4xl leading-tight font-medium tracking-tight lg:text-5xl">
              Бэлгийн <em className="font-normal">сонголт</em>
            </h2>
            <p className="text-muted-foreground max-w-sm text-pretty">{formatMnt(GIFTS_UNDER_MNT)} хүртэл үнэтэй, бэлэглэхэд тохиромжтой эдлэл.</p>
            <Link href={GIFTS_HREF} className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full px-7")}>
              Бэлэг үзэх <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
          <div className="relative min-h-72">
            <Image src="/images/gift-edit.jpg" alt="Боосон бэлэг, керамик аяга, лаа, меринос ороолт" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            <div className="from-secondary absolute inset-y-0 left-0 hidden w-1/4 bg-linear-to-r md:block" />
          </div>
        </div>
      </section>

      {stylistMode() && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="bg-card grid items-center gap-10 rounded-3xl border p-8 sm:p-12 lg:grid-cols-2 lg:gap-16 lg:p-16">
            <div className="space-y-6">
              <Eyebrow>AI stylist</Eyebrow>
              <h2 className="font-heading text-4xl leading-tight font-medium tracking-tight text-balance lg:text-5xl">
                Юу хайхаа мэдэхгүй байна уу? <em className="font-normal">Асуугаарай.</em>
              </h2>
              <p className="text-muted-foreground max-w-md text-pretty">Бэлгийн санаа, өрөөнд тохирох эдлэл, хэмжээ өнгөний сонголт, захиалгын мэдээлэл. Өдөрт 3 мессеж үнэгүй.</p>
              <AskStylistButton variant="default" className="h-12 px-7">
                Stylist-тэй ярилцах
              </AskStylistButton>
            </div>
            {/* Статик жишээ яриа: бодит чат биш */}
            <div className="bg-background space-y-3 rounded-2xl border p-5 text-sm" aria-hidden>
              <p className="bg-primary text-primary-foreground ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5">{formatMnt(GIFTS_UNDER_MNT)} хүртэл, найздаа бэлэг хайж байна</p>
              <p className="bg-secondary w-fit max-w-[85%] rounded-2xl rounded-bl-md px-4 py-2.5">Энэ үнэд багтах, өдөр тутам хэрэглэж болох нэг эдлэлийг санал болгоё.</p>
              {giftSample && (
                <div className="bg-card flex items-center gap-3 rounded-xl border p-2.5">
                  <Image src={giftSample.image} alt="" width={64} height={64} className="bg-muted size-16 shrink-0 rounded-lg object-cover" />
                  <div>
                    <p className="font-medium">{giftSample.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {giftSample.categoryName} · {formatMnt(giftSample.priceMnt)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {showMockContent && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeading eyebrow="4.9 дундаж · 2,300+ сэтгэгдэл" title="Гэрт нь очсон эдлэл" />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {TESTIMONIALS.map((r) => (
              <figure key={r.name} className="bg-card flex flex-col gap-6 rounded-2xl border p-7">
                <div className="flex gap-0.5" role="img" aria-label="5 одноос 5">
                  {Array.from({ length: 5 }, (_, i) => (
                    <StarIcon key={i} className="fill-caramel text-caramel size-4" />
                  ))}
                </div>
                <blockquote className="font-heading text-xl leading-snug text-pretty">«{r.quote}»</blockquote>
                <figcaption className="mt-auto flex items-center gap-3 text-sm">
                  <span className="bg-secondary grid size-10 place-items-center rounded-full font-medium">{r.name[0]}</span>
                  <span>
                    <span className="block font-medium">{r.name}</span>
                    <span className="text-muted-foreground block text-xs">{r.product}</span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
