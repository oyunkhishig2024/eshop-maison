"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/account", label: "Профайл", exact: true },
  { href: "/account/orders", label: "Захиалга", exact: false },
  { href: "/wishlist", label: "Хадгалсан бараа", exact: false },
] as const;

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Бүртгэлийн цэс" className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {LINKS.map((link) => {
        const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-full px-3 py-2 md:px-4 text-sm whitespace-nowrap transition-colors md:rounded-xl", active ? "bg-secondary text-foreground font-medium" : "text-muted-foreground hover:text-foreground")}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
