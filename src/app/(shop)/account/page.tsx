import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/account/sign-out-button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Миний бүртгэл" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12">
      <h1 className="font-heading text-4xl font-medium tracking-tight">Миний бүртгэл</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-24 w-full" />}>
        <Profile />
      </Suspense>
    </main>
  );
}

async function Profile() {
  const user = await requireUser("/account");
  return (
    <div className="mt-6 space-y-4">
      <p>
        {user.name} <span className="text-muted-foreground">· {user.email}</span>
      </p>
      <p className="flex gap-4 text-sm underline underline-offset-4">
        <Link href="/account/orders">Миний захиалга</Link>
        {user.role === "admin" && <Link href="/admin">Админ</Link>}
      </p>
      <SignOutButton />
    </div>
  );
}
