"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main role="alert" className="mx-auto w-full max-w-xl space-y-4 px-4 py-20 text-center">
      <h1 className="font-heading text-3xl">Хуудсыг ачаалж чадсангүй</h1>
      <p className="text-muted-foreground text-sm">Дахин оролдоно уу. Давтагдвал серверийн логоос алдааны кодоор хайна уу.</p>
      {digest && <p className="text-muted-foreground text-xs">Алдааны код: {digest}</p>}
      <div className="flex justify-center gap-3">
        <Button onClick={() => retry()}>Дахин оролдох</Button>
        <Link href="/admin" className="self-center text-sm underline underline-offset-4">
          Самбар руу
        </Link>
      </div>
    </main>
  );
}
