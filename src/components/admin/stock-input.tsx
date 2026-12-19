"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { setStockAction } from "@/server/admin-actions";

/** Талбараас гарахад хадгална. Хэн нэгэн хооронд нь худалдан авсан бол дарж бичихгүй, одоогийн утгыг харуулна. */
export function StockInput({ variantId, stock, label }: { variantId: number; stock: number; label: string }) {
  const [saved, setSaved] = useState(stock);
  const [value, setValue] = useState(String(stock));
  const [pending, start] = useTransition();
  const [prop, setProp] = useState(stock);
  // Сервер шинэ утга өгвөл (refresh) талбарыг түүнтэй тааруулна.
  if (prop !== stock) {
    setProp(stock);
    setSaved(stock);
    setValue(String(stock));
  }

  const commit = () => {
    if (!/^\d{1,6}$/.test(value)) {
      setValue(String(saved));
      toast.error("Нөөц 0-ээс 100,000 хоорондын бүхэл тоо байна.");
      return;
    }
    const next = Number(value);
    if (next === saved) return;
    start(async () => {
      const result = await setStockAction({ variantId, expected: saved, next });
      if (result.ok) {
        setSaved(result.stock);
        toast.success("Нөөцийг хадгаллаа.");
      } else {
        if (result.current !== undefined) {
          setSaved(result.current);
          setValue(String(result.current));
        }
        toast.error(result.error);
      }
    });
  };

  return (
    <Input
      aria-label={label}
      inputMode="numeric"
      className="w-24 text-right tabular-nums"
      value={value}
      disabled={pending}
      onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}
