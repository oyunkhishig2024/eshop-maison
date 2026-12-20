"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Stage } from "@/lib/order-state";
import { advanceOrderAction, setTrackingAction } from "@/server/admin-actions";

const STEP: Record<Exclude<Stage, "paid">, { label: string; hint: string }> = {
  processing: { label: "Бэлтгэж эхлэх", hint: "Бараа савлаж байна гэж тэмдэглэнэ." },
  shipped: { label: "Илгээсэн болгох", hint: "Жолооч бараа авч явсан." },
  delivered: { label: "Хүргэгдсэн болгох", hint: "Хэрэглэгч бараагаа авсан." },
};

export function FulfillmentCard({ orderId, next, shipped, carrier, trackingNumber }: { orderId: number; next: Stage | null; shipped: boolean; carrier: string | null; trackingNumber: string | null }) {
  const [pending, start] = useTransition();
  const [carrierValue, setCarrier] = useState(carrier ?? "");
  const [tracking, setTracking] = useState(trackingNumber ?? "");
  const step = next && next !== "paid" ? STEP[next] : null;

  const run = (job: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    start(async () => {
      const result = await job();
      if (result.ok) toast.success(success);
      else toast.error(result.error ?? "Алдаа гарлаа.");
    });

  return (
    <section className="bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="fulfillment-title">
      <h2 id="fulfillment-title" className="font-heading text-xl">
        Хүргэлт
      </h2>
      {(next === "shipped" || shipped) && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="carrier">Жолооч / үйлчилгээ</Label>
            <Input id="carrier" value={carrierValue} maxLength={80} onChange={(e) => setCarrier(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tracking">Хяналтын дугаар</Label>
            <Input id="tracking" value={tracking} maxLength={80} onChange={(e) => setTracking(e.target.value)} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {step ? (
          <Button
            className="rounded-full"
            disabled={pending}
            onClick={() => run(() => advanceOrderAction({ orderId, to: next as "processing" | "shipped" | "delivered", carrier: carrierValue, trackingNumber: tracking }), "Төлөв шинэчлэгдлээ.")}
          >
            {step.label}
          </Button>
        ) : (
          <p className="text-muted-foreground text-sm">Дараагийн алхам алга.</p>
        )}
        {shipped && (
          <Button variant="outline" className="rounded-full" disabled={pending} onClick={() => run(() => setTrackingAction({ orderId, carrier: carrierValue, trackingNumber: tracking }), "Хадгаллаа.")}>
            Хяналтын мэдээлэл хадгалах
          </Button>
        )}
      </div>
      {step && <p className="text-muted-foreground text-xs">{step.hint} Төлөвийг зөвхөн нэг алхмаар урагшлуулна. «Хүргэлтэд гарсан», «Хүргэгдсэн» болгоход хэрэглэгчид и-мэйл автоматаар явна.</p>}
    </section>
  );
}
