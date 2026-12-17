"use client";

import { LayoutDashboardIcon, LogOutIcon, MenuIcon, PackageIcon, SearchIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLinkItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { signOut } from "@/lib/auth/client";
import type { SessionUser } from "@/lib/auth/session";
import type { SearchItem } from "@/lib/catalog";
import { STORE_NAME } from "@/lib/constants";
import { SHOP_LINKS } from "@/lib/nav";
import { SearchBox, type SearchCategory } from "./search-box";

// Энгийн <Link>: SheetClose-оор ороовол холбоос дэлгэц уншигчид «товч» болж харагдана.
export function MobileMenu({ categories }: { categories: SearchCategory[] }) {
  const [open, setOpen] = useState(false);
  const link = (href: string, label: string) => (
    <Link key={href} href={href} onClick={() => setOpen(false)}>
      {label}
    </Link>
  );
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Цэс нээх" />}>
        <MenuIcon />
      </SheetTrigger>
      <SheetContent side="left" className="overflow-y-auto p-6">
        <SheetTitle className="font-heading text-2xl">{STORE_NAME}</SheetTitle>
        <nav aria-label="Дэлгүүр" className="font-heading flex flex-col gap-4 text-xl">
          {SHOP_LINKS.map((item) => link(item.href, item.label))}
        </nav>
        <div className="border-t pt-5">
          <p className="text-muted-foreground text-[0.7rem] tracking-wider uppercase">Ангилал</p>
          <nav aria-label="Ангилал" className="mt-3 flex flex-col gap-3">
            {categories.map((c) => link(`/categories/${c.slug}`, c.name))}
          </nav>
        </div>
        <nav aria-label="Бүртгэл" className="text-muted-foreground mt-auto flex flex-col gap-3 border-t pt-5">
          {link("/account", "Миний бүртгэл")}
          {link("/account/orders", "Миний захиалга")}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function MobileSearch({ index, categories }: { index: SearchItem[]; categories: SearchCategory[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Хайх" />}>
        <SearchIcon />
      </SheetTrigger>
      <SheetContent side="top" className="max-h-[85svh] overflow-y-auto p-4 pt-12">
        <SheetTitle className="sr-only">Хайх</SheetTitle>
        <SearchBox index={index} categories={categories} inline autoFocus onDone={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

/** Session орж ирэх хүртэлх орлуулагч (header өөрөө static). */
export function AccountMenuFallback() {
  return (
    <Button variant="ghost" size="icon" aria-label="Бүртгэл" disabled>
      <UserIcon />
    </Button>
  );
}

export function AccountMenu({ user }: { user: SessionUser | null }) {
  if (!user) {
    return (
      <Link href="/auth/sign-in" aria-label="Нэвтрэх" className={buttonVariants({ variant: "ghost", size: "icon" })}>
        <UserIcon />
      </Link>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Бүртгэлийн цэс" />}>
        <UserIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-60 p-1.5">
        <div className="flex items-center gap-3 px-1.5 py-2">
          <span className="bg-secondary font-heading grid size-9 shrink-0 place-items-center rounded-full">{(user.name || user.email)[0].toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="text-muted-foreground block truncate text-xs">{user.email}</span>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<Link href="/account" />}>
          <UserIcon /> Миний бүртгэл
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<Link href="/account/orders" />}>
          <PackageIcon /> Миний захиалга
        </DropdownMenuLinkItem>
        {user.role === "admin" && (
          <DropdownMenuLinkItem render={<Link href="/admin" />}>
            <LayoutDashboardIcon /> Админ самбар
          </DropdownMenuLinkItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOutIcon /> Гарах
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
