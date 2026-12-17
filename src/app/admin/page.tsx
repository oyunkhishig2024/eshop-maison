import { Suspense } from "react";
import { TestPayment } from "@/components/admin/test-payment";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth/session";

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12">
      <Suspense fallback={<Skeleton className="h-24 w-full" />}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function Dashboard() {
  const admin = await requireAdmin("/admin");
  return (
    <>
      <h1 className="font-heading text-4xl font-medium tracking-tight">Админ самбар</h1>
      <p className="text-muted-foreground mt-2">{admin.name}. Самбарыг 6-р үед бүтээнэ.</p>
      <TestPayment />
    </>
  );
}
