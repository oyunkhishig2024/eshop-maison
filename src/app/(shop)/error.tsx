"use client";

import Link from "next/link";
import { useEffect } from "react";
import { buttonVariants, Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Дэлгүүрийн хуудас дотор гарсан алдаа: header, footer үлдэнэ. Алдааны дэлгэрэнгүйг хэрэглэгчид үзүүлэхгүй, digest-ээр серверийн логоос олно.
export default function ShopError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-center px-6 py-28 text-center">
      <p className="text-muted-foreground text-xs tracking-[0.25em] uppercase">Алдаа</p>
      <h1 className="font-heading mt-3 text-4xl tracking-tight sm:text-5xl">Ямар нэг юм буруу боллоо</h1>
      <p className="text-muted-foreground mt-4">Хуудсыг ачаалж чадсангүй. Дахин оролдоно уу. Асуудал давтагдвал бидэнтэй холбогдоно уу.</p>
      {digest && <p className="text-muted-foreground mt-2 text-xs">Алдааны код: {digest}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button size="lg" className="h-11 rounded-full px-6" onClick={() => retry()}>
          Дахин оролдох
        </Button>
        <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 rounded-full px-6")}>
          Нүүр хуудас
        </Link>
      </div>
    </div>
  );
}
