import type { Metadata } from "next";
import { Suspense } from "react";
import { WishlistGrid } from "@/components/account/wishlist-grid";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Хадгалсан бараа", robots: { index: false } };

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 pt-10 sm:px-6 md:pt-14">
      <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Хадгалсан бараа</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Saved />
      </Suspense>
    </div>
  );
}

// proxy redirect хийдэг ч эрхийг хуудас өөрөө шалгана.
async function Saved() {
  await requireUser("/wishlist");
  return <WishlistGrid />;
}
