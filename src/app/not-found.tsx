import Link from "next/link";
import { LogoMark } from "@/components/shop/logo";
import { SiteFooter } from "@/components/shop/site-footer";
import { SiteHeader } from "@/components/shop/site-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Зөвхөн root layout дотор зурагддаг тул дэлгүүрийн header, footer-ийг өөрөө авчирна.
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-center px-6 py-28 text-center">
        <LogoMark className="text-caramel size-12" />
        <p className="text-muted-foreground mt-8 text-xs tracking-[0.25em] uppercase">404</p>
        <h1 className="font-heading mt-3 text-4xl tracking-tight sm:text-5xl">Хуудас олдсонгүй</h1>
        <p className="text-muted-foreground mt-4">Таны хайсан хуудас нүүсэн эсвэл байхгүй байна.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-full px-6")}>
            Нүүр хуудас
          </Link>
          <Link href="/products" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-6")}>
            Бүх бараа
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
