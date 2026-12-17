import Link from "next/link";
import { Suspense } from "react";
import { getUser } from "@/lib/auth/session";
import { SHOP_LINKS } from "@/lib/nav";
import { getCatalog, getSearchIndex } from "@/server/catalog";
import { AccountMenu, AccountMenuFallback, MobileMenu, MobileSearch } from "./header-actions";
import { Logo } from "./logo";
import { SearchBox } from "./search-box";

export async function SiteHeader() {
  const [{ categories: all }, index] = await Promise.all([getCatalog(), getSearchIndex()]);
  const categories = all.map(({ slug, name }) => ({ slug, name }));
  return (
    <header className="bg-background/85 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <MobileMenu categories={categories} />

        <Logo />

        <nav className="hidden gap-7 text-sm md:flex">
          {SHOP_LINKS.map((item) => (
            <Link key={item.href} href={item.href} className="text-muted-foreground hover:text-foreground whitespace-nowrap transition-colors">
              {item.label}
            </Link>
          ))}
        </nav>

        <SearchBox index={index} categories={categories} className="ml-auto hidden w-64 lg:block xl:w-72" />

        <div className="ml-auto flex items-center gap-0.5 lg:ml-0">
          <MobileSearch index={index} categories={categories} />
          <Suspense fallback={<AccountMenuFallback />}>
            <Account />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function Account() {
  return <AccountMenu user={await getUser()} />;
}
