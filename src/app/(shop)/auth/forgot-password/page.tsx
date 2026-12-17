import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/account/auth-form";

export const metadata: Metadata = { title: "Нууц үг сэргээх" };

export default function ForgotPasswordPage() {
  return (
    <>
      <p className="text-caramel text-sm font-medium tracking-widest uppercase">Нууц үгээ мартсан</p>
      <h1 className="font-heading mt-3 text-4xl font-medium tracking-tight">Нууц үг сэргээх</h1>
      <p className="text-muted-foreground mt-2 mb-8 text-sm">Шинэ нууц үг тохируулах кодыг имэйлээр илгээнэ.</p>
      <ForgotPasswordForm />
    </>
  );
}
