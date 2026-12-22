"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LegalConsent } from "@/components/shop/legal-consent";
import { Textarea } from "@/components/ui/textarea";
import { DISTRICTS, orderTotals } from "@/lib/checkout";
import { EXPRESS_SHIPPING_MNT } from "@/lib/constants";
import { VAT_NOTE } from "@/lib/vat";
import { formatMnt } from "@/lib/utils";
import { startCheckout, type CheckoutState } from "@/server/checkout";

export type SummaryLine = { key: string; name: string; options: string; qty: number; totalMnt: number; image: string };

const card = "bg-card rounded-2xl border p-5 sm:p-6";

function Field({ name, label, error, children }: { name: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      {children}
      {error && (
        <p id={`${name}-error`} className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

function Choice({ name, value, checked, onChange, title, hint }: { name: string; value: string; checked: boolean; onChange: () => void; title: string; hint: string }) {
  return (
    <label className="has-checked:border-foreground hover:border-foreground/40 flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="accent-primary mt-1" />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </span>
    </label>
  );
}

export function CheckoutForm({ lines, subtotalMnt, defaultName }: { lines: SummaryLine[]; subtotalMnt: number; defaultName: string }) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(startCheckout, {});
  const [shipping, setShipping] = useState<"standard" | "express">("standard");
  const [receipt, setReceipt] = useState<"citizen" | "organization">("citizen");
  const totals = orderTotals(subtotalMnt, shipping);
  const errors = state.fields ?? {};
  const invalid = (name: string) => ({ id: name, name, "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `${name}-error` : undefined });

  return (
    <form
      noValidate
      // action={…} биш: React амжилтгүй илгээлтийн дараа форм-ыг цэвэрлэдэг тул.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-8 lg:grid-cols-[1fr_24rem] lg:items-start lg:gap-12"
    >
      <div className="space-y-6">
        <section className={card}>
          <h2 className="font-heading text-2xl">Хүргэлтийн хаяг</h2>
          <p className="text-muted-foreground mt-1 text-sm">Одоогоор зөвхөн Улаанбаатар хотод хүргэнэ.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field name="name" label="Хүлээн авагчийн нэр" error={errors.name}>
              <Input {...invalid("name")} defaultValue={defaultName} autoComplete="name" />
            </Field>
            <Field name="phone" label="Утас" error={errors.phone}>
              <Input {...invalid("phone")} inputMode="numeric" autoComplete="tel-national" maxLength={8} />
            </Field>
            <Field name="district" label="Дүүрэг" error={errors.district}>
              <select {...invalid("district")} defaultValue="" className="border-input bg-background aria-invalid:border-destructive h-9 w-full rounded-lg border px-2.5 text-sm">
                <option value="" disabled>
                  Сонгох
                </option>
                {DISTRICTS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </Field>
            <Field name="khoroo" label="Хороо" error={errors.khoroo}>
              <Input {...invalid("khoroo")} inputMode="numeric" maxLength={2} />
            </Field>
            <div className="sm:col-span-2">
              <Field name="detail" label="Дэлгэрэнгүй хаяг" error={errors.detail}>
                <Textarea {...invalid("detail")} rows={3} placeholder="Байр, орц, давхар, тоот, орцны код" autoComplete="street-address" />
              </Field>
            </div>
          </div>
        </section>

        <section className={card}>
          <h2 className="font-heading text-2xl">Хүргэлтийн төрөл</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Choice name="shippingMethod" value="standard" checked={shipping === "standard"} onChange={() => setShipping("standard")} title="Стандарт" hint={`1–3 ажлын өдөр · ${orderTotals(subtotalMnt, "standard").shippingMnt ? formatMnt(orderTotals(subtotalMnt, "standard").shippingMnt) : "Үнэгүй"}`} />
            <Choice name="shippingMethod" value="express" checked={shipping === "express"} onChange={() => setShipping("express")} title="Шуурхай" hint={`Тэр өдөртөө эсвэл маргааш · ${formatMnt(EXPRESS_SHIPPING_MNT)}`} />
          </div>
        </section>

        <section className={card}>
          <h2 className="font-heading text-2xl">Төлбөрийн баримт (eBarimt)</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Choice name="receipt" value="citizen" checked={receipt === "citizen"} onChange={() => setReceipt("citizen")} title="Иргэн" hint="Хувь хүний баримт" />
            <Choice name="receipt" value="organization" checked={receipt === "organization"} onChange={() => setReceipt("organization")} title="Байгууллага" hint="Регистрийн дугаараар" />
          </div>
          <div className="mt-4 max-w-xs">
            {receipt === "citizen" ? (
              <Field name="consumerNo" label="eBarimt дугаар (заавал биш)" error={errors.consumerNo}>
                <Input {...invalid("consumerNo")} inputMode="numeric" maxLength={8} />
              </Field>
            ) : (
              <Field name="customerRegNo" label="Байгууллагын регистр" error={errors.customerRegNo}>
                <Input {...invalid("customerRegNo")} inputMode="numeric" maxLength={7} />
              </Field>
            )}
          </div>
        </section>
      </div>

      <aside aria-label="Захиалгын дүн" className={`${card} space-y-5 lg:sticky lg:top-28`}>
        <h2 className="font-heading text-2xl">Захиалгын дүн</h2>
        <ul className="space-y-3">
          {lines.map((l) => (
            <li key={l.key} className="flex gap-3 text-sm">
              <span className="bg-muted relative size-14 shrink-0 overflow-hidden rounded-lg">
                <Image src={l.image} alt="" fill sizes="56px" loading="eager" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{l.name}</span>
                <span className="text-muted-foreground text-xs">{[l.options, `${l.qty} ширхэг`].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="tabular-nums">{formatMnt(l.totalMnt)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Бараа</dt>
            <dd className="tabular-nums">{formatMnt(totals.subtotalMnt)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Хүргэлт</dt>
            <dd className="tabular-nums">{totals.shippingMnt ? formatMnt(totals.shippingMnt) : "Үнэгүй"}</dd>
          </div>
          <div className="flex justify-between border-t pt-3 text-base font-semibold">
            <dt>Нийт</dt>
            <dd className="tabular-nums" data-testid="checkout-total">
              {formatMnt(totals.totalMnt)}
            </dd>
          </div>
        </dl>
        <p className="text-muted-foreground text-xs">{[VAT_NOTE, "Бараа 30 минутын турш танд хадгалагдана."].filter(Boolean).join(" ")}</p>
        {state.error && (
          <p role="alert" className="text-destructive text-sm">
            {state.error}
          </p>
        )}
        <Button type="submit" size="lg" className="h-12 w-full rounded-full text-base" disabled={pending}>
          {pending ? "Нэхэмжлэх үүсгэж байна…" : "QPay-ээр төлөх"}
        </Button>
        <LegalConsent action="QPay-ээр төлөх" />
      </aside>
    </form>
  );
}
