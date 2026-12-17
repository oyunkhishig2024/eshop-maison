import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Захиалга цуцлагдлаа" };

// Зөвхөн мэдээлэл: цуцлалтыг server action хийдэг, GET хүсэлт юу ч өөрчлөхгүй.
export default function CancelPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 pt-16 pb-16 text-center">
      <h1 className="font-heading text-3xl tracking-tight md:text-4xl">Захиалга цуцлагдлаа</h1>
      <p className="text-muted-foreground mt-3">Мөнгө хасагдаагүй. Сагс тань хэвээр байгаа, барааг нөөцөд буцаалаа. Өмнөх QR кодоор төлбөр бүү хийгээрэй.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/cart" className={cn(buttonVariants(), "h-12 rounded-full px-7")}>
          Сагс руу буцах
        </Link>
        <Link href="/products" className={cn(buttonVariants({ variant: "outline" }), "h-12 rounded-full px-7")}>
          Дэлгүүр үзэх
        </Link>
      </div>
    </div>
  );
}
