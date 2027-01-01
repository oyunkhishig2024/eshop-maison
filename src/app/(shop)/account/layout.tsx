import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountNav } from "@/components/account/account-nav";

export const metadata: Metadata = { robots: { index: false } };

// Layout эрх хамгаалахгүй: хуудас бүр requireUser()-ийг өөрөө дуудна.
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-12 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12">
      <aside className="min-w-0">
        <Suspense fallback={<div className="h-10" />}>
          <AccountNav />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
