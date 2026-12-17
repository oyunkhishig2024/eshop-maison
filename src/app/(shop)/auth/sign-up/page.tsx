import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/account/auth-form";

export const metadata: Metadata = { title: "Бүртгүүлэх" };

export default function SignUpPage() {
  return (
    <>
      <p className="text-caramel text-sm font-medium tracking-widest uppercase">Maison-д нэгдэх</p>
      <h1 className="font-heading mt-3 text-4xl font-medium tracking-tight">Бүртгүүлэх</h1>
      <p className="text-muted-foreground mt-2 mb-8 text-sm">Хурдан захиалж, захиалгын явцаа хянаарай.</p>
      {/* AuthForm ?next= уншдаг тул Suspense дотор. */}
      <Suspense>
        <AuthForm mode="sign-up" />
      </Suspense>
    </>
  );
}
