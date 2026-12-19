"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { STORE_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "Самбар" },
  { href: "/admin/orders", label: "Захиалга" },
  { href: "/admin/products", label: "Бараа" },
  { href: "/admin/inventory", label: "Нөөц" },
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <header className="bg-background/85 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 sm:h-14 sm:flex-nowrap sm:py-0">
        <Link href="/admin" className="font-heading text-lg whitespace-nowrap">
          {STORE_NAME} <span className="text-muted-foreground font-sans text-sm">Админ</span>
        </Link>
        <nav aria-label="Админ цэс" className="order-last flex w-full gap-1 overflow-x-auto text-sm sm:order-none sm:w-auto sm:flex-1">
          {LINKS.map((link) => {
            const active = link.href === "/admin" ? pathname === link.href : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn("rounded-full px-3 py-1.5 whitespace-nowrap transition-colors", active ? "bg-secondary text-foreground font-medium" : "text-muted-foreground hover:text-foreground")}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <Link href="/" className="text-muted-foreground hover:text-foreground ml-auto text-sm whitespace-nowrap sm:ml-0">
          Дэлгүүр →
        </Link>
      </div>
    </header>
  );
}
