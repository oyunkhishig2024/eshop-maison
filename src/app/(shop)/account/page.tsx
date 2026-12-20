import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AddressLines } from "@/components/account/order";
import { DeleteAccount } from "@/components/account/delete-account";
import { ProfileForm } from "@/components/account/profile-form";
import { SignOutButton } from "@/components/account/sign-out-button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { ORDER_STATUS_LABEL, orderNumber } from "@/lib/orders";
import { formatDate, formatMnt } from "@/lib/utils";
import { getAccountSummary } from "@/server/account";

export const metadata: Metadata = { title: "Миний бүртгэл" };

export default function AccountPage() {
  return (
    <>
      <h1 className="font-heading text-4xl font-medium tracking-tight">Миний бүртгэл</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-96 w-full rounded-2xl" />}>
        <Profile />
      </Suspense>
    </>
  );
}

const Card = ({ title, id, children }: { title: string; id: string; children: React.ReactNode }) => (
  <section aria-labelledby={id} className="bg-card rounded-2xl border p-5">
    <h2 id={id} className="font-heading mb-4 text-xl">
      {title}
    </h2>
    {children}
  </section>
);

async function Profile() {
  const user = await requireUser("/account");
  const { recent, address } = await getAccountSummary();
  return (
    <div className="mt-6 space-y-6">
      <Card title="Профайл" id="profile-title">
        <ProfileForm name={user.name} email={user.email} />
        <div className="mt-5 flex flex-wrap items-center gap-4 border-t pt-5">
          <SignOutButton />
          {user.role === "admin" && (
            <Link href="/admin" className="text-sm underline underline-offset-4">
              Админ самбар
            </Link>
          )}
        </div>
      </Card>

      <Card title="Сүүлийн хүргэх хаяг" id="address-title">
        {address ? <AddressLines address={address} /> : <p className="text-muted-foreground text-sm">Захиалга өгсний дараа хаяг энд харагдана.</p>}
      </Card>

      <Card title="Сүүлийн захиалга" id="recent-title">
        {recent.length === 0 ? (
          <p className="text-muted-foreground text-sm">Захиалга алга байна.</p>
        ) : (
          <ul className="divide-y text-sm">
            {recent.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.id}`} className="flex flex-wrap justify-between gap-2 py-3">
                  <span className="font-medium">{orderNumber(o.id)}</span>
                  <span className="text-muted-foreground">
                    {formatDate(o.createdAt)} · {ORDER_STATUS_LABEL[o.status]} · {formatMnt(o.totalMnt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/account/orders" className="mt-3 inline-block text-sm underline underline-offset-4">
          Бүх захиалга
        </Link>
      </Card>

      <Card title="AI яриа" id="ai-title">
        <p className="text-muted-foreground text-sm">Яриа хадгалагддаггүй тул энд жагсаалт харагдахгүй. Stylist-тэй ярилцсаны дараа түүх үлдэхгүй.</p>
      </Card>

      <Card title="Бүртгэл устгах" id="delete-title">
        <p className="text-muted-foreground mb-4 text-sm">Бүртгэл, сагс, хадгалсан бараа, сэтгэгдэл устна. Захиалгын түүх нягтлангийн бүртгэлд үлдэнэ.</p>
        <DeleteAccount email={user.email} />
      </Card>
    </div>
  );
}
