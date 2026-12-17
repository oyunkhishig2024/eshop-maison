import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/account/auth-form";

export const metadata: Metadata = { title: "Нэвтрэх" };

export default function SignInPage() {
  return (
    <>
      <p className="text-caramel text-sm font-medium tracking-widest uppercase">Тавтай морил</p>
      <h1 className="font-heading mt-3 text-4xl font-medium tracking-tight">Нэвтрэх</h1>
      <p className="text-muted-foreground mt-2 mb-8 text-sm">Захиалгаа хянаж, хадгалсан барааныхаа жагсаалтыг үзээрэй.</p>
      {/* AuthForm ?next= уншдаг тул Suspense дотор. */}
      <Suspense>
        <AuthForm mode="sign-in" />
      </Suspense>
    </>
  );
}
