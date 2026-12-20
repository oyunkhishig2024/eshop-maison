import { HeartIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/auth/session";
import { showMockContent } from "@/lib/mock-content";
import { NAV_LINKS } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { AccountMenu, AccountMenuFallback, CartButton, MobileMenu, MobileSearch } from "./header-actions";
import { Logo } from "./logo";
import { SearchBox } from "./search-box";

export function SiteHeader() {
  return (
    <header className="bg-background/85 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <MobileMenu />

        <Logo />

        <nav className="hidden gap-7 text-sm lg:flex">
          {NAV_LINKS.map((item) => (
            <Link key={item.href} href={item.href} className="text-muted-foreground hover:text-foreground whitespace-nowrap transition-colors">
              {item.label}
            </Link>
          ))}
        </nav>

        <SearchBox visual={showMockContent} className="ml-auto hidden w-64 xl:block xl:w-72" />

        <div className="ml-auto flex items-center gap-0.5 xl:ml-0">
          <MobileSearch visual={showMockContent} />
          <Link href="/wishlist" aria-label="Хадгалсан бараа" className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "hidden sm:inline-flex")}>
            <HeartIcon />
          </Link>
          <Suspense fallback={<AccountMenuFallback />}>
            <Account />
          </Suspense>
          <CartButton />
        </div>
      </div>
    </header>
  );
}

async function Account() {
  return <AccountMenu user={await getUser()} />;
}
