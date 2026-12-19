"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { REFUND_METHODS } from "@/lib/order-state";
import { formatMnt } from "@/lib/utils";
import { refundOrderAction } from "@/server/admin-actions";

export type RefundItem = { id: number; name: string; options: string | null; qty: number; restockable: number };

export function RefundDialog({ orderId, left, items, fullOnly, defaultRestock }: { orderId: number; left: number; items: RefundItem[]; fullOnly: boolean; defaultRestock: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [amount, setAmount] = useState(String(left));
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState<string>(REFUND_METHODS[0]);
  const [reference, setReference] = useState("");
  const [restock, setRestock] = useState<Record<number, string>>(() => Object.fromEntries(items.map((i) => [i.id, String(defaultRestock ? i.restockable : 0)])));

  const submit = () =>
    start(async () => {
      setError(undefined);
      const result = await refundOrderAction({
        orderId,
        amountMnt: Number(amount),
        reason,
        method,
        bankReference: reference,
        restock: fullOnly ? [] : items.map((i) => ({ itemId: i.id, qty: Math.min(i.restockable, Math.max(0, Math.trunc(Number(restock[i.id]) || 0))) })).filter((r) => r.qty > 0),
      });
      if (!result.ok) return setError(result.error);
      toast.success("Буцаалтыг бүртгэлээ.");
      setOpen(false);
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="rounded-full" />}>Буцаалт бүртгэх</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Буцаалт бүртгэх</DialogTitle>
          <DialogDescription>
            Энэ товч мөнгө шилжүүлэхгүй. Эхлээд банкаар хэрэглэгч рүү мөнгийг гараар шилжүүлээд, гүйлгээний дугаарыг энд бүртгэнэ. Буцаах боломжтой дүн: {formatMnt(left)}.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="refund-amount">Дүн (₮)</Label>
            <Input id="refund-amount" inputMode="numeric" value={amount} readOnly={fullOnly} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
            {fullOnly && <p className="text-muted-foreground text-xs">Цуцлагдсан захиалгыг бүтнээр нь буцаана.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="refund-reason">Шалтгаан</Label>
            <Input id="refund-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="refund-method">Хэрхэн буцаасан</Label>
              <select id="refund-method" value={method} onChange={(e) => setMethod(e.target.value)} className="border-input bg-background h-8 w-full rounded-lg border px-2 text-sm">
                {REFUND_METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-ref">Гүйлгээний дугаар</Label>
              <Input id="refund-ref" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
            </div>
          </div>
          {!fullOnly && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Нөөцөд буцаах</legend>
              <p className="text-muted-foreground text-xs">Зөвхөн бараа бодитоор буцаж ирсэн мөрийг сонгоно. Мөр бүрийг нэг л удаа буцаана.</p>
              {items.map((i) => (
                <div key={i.id} className="flex items-center gap-3 text-sm">
                  <label htmlFor={`restock-${i.id}`} className="min-w-0 flex-1 truncate">
                    {i.name}
                    {i.options && <span className="text-muted-foreground"> · {i.options}</span>}
                  </label>
                  <Input id={`restock-${i.id}`} className="w-16 text-right" inputMode="numeric" disabled={i.restockable === 0} value={restock[i.id] ?? "0"} onChange={(e) => setRestock((r) => ({ ...r, [i.id]: e.target.value.replace(/\D/g, "") }))} />
                  <span className="text-muted-foreground w-10 text-xs">/ {i.restockable}</span>
                </div>
              ))}
            </fieldset>
          )}
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" className="rounded-full" disabled={pending}>
              Буцаалтыг бүртгэх
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
