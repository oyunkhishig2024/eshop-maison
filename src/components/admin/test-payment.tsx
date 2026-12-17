"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { createTestOrder, type CheckoutState } from "@/server/checkout";

export function TestPayment() {
  const [state, action, pending] = useActionState<CheckoutState>(createTestOrder, {});
  return (
    <form action={action} className="bg-card mt-8 space-y-3 rounded-2xl border p-6">
      <h2 className="font-heading text-2xl">Төлбөрийн туршилт</h2>
      <p className="text-muted-foreground text-sm">100₮-ийн захиалга үүсгэж QPay урсгалыг шалгана. Бодит горимд жинхэнэ мөнгө шилжинэ. Тайланд орохгүй.</p>
      {state.error && (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      )}
      <Button type="submit" className="rounded-full" disabled={pending}>
        100₮-ийн туршилтын төлбөр
      </Button>
    </form>
  );
}
