"use client";

import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import type { BankLink, OrderStatus, PaymentStatus } from "@/db/schema";
import { cn, formatMnt } from "@/lib/utils";
import { cancelOrder, simulatePayment } from "@/server/checkout";

type Live = { order: OrderStatus; payment: PaymentStatus | null };
type Props = Live & { orderId: number; number: string; totalMnt: number; qrImage: string | null; urls: BankLink[]; holdExpiresAt: string | null; mock: boolean };

const card = "bg-card mx-auto max-w-md rounded-2xl border p-6 text-center";
/** Банкны апп-ын deeplink: гаднаас ирсэн утга тул script ажиллуулах scheme-ийг хаана. */
const safeLink = (link: string) => /^(?!javascript:|data:|vbscript:)[a-z][a-z0-9+.-]*:/i.test(link);

function useCountdown(until: string | null) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!until) return;
    const tick = () => setLeft(Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return left;
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={card}>
      <h2 className="font-heading text-2xl">{title}</h2>
      <div className="text-muted-foreground mt-3 space-y-4 text-sm">{children}</div>
    </div>
  );
}

export function PayPanel({ orderId, number, totalMnt, qrImage, urls, holdExpiresAt, mock, order, payment }: Props) {
  const router = useRouter();
  const [live, setLive] = useState<Live | null>(null);
  const [busy, startBusy] = useTransition();
  const now = live ?? { order, payment };
  const pending = now.order === "pending" && (now.payment === "open" || now.payment === "creating");
  // Hold дууссан ч нэхэмжлэх төлөгдөж болох тул үргэлжлүүлэн асууна: хожуу төлбөр шууд харагдана.
  const waiting = pending || now.payment === "open";
  const left = useCountdown(pending ? holdExpiresAt : null);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/payments/${orderId}/status`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return undefined;
    const next: Live = await res.json();
    setLive(next);
    if (next.payment === "paid") router.replace(`/checkout/success?order=${orderId}`);
    // QR бэлэн болсон бол server-ээс дахин авна.
    else if (payment === "creating" && next.payment === "open") router.refresh();
    return next;
  }, [orderId, payment, router]);

  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!document.hidden) await refresh(); // нуугдсан tab дээр асуухгүй
      if (!stopped) timer = setTimeout(tick, 3000);
    };
    timer = setTimeout(tick, 3000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [waiting, refresh]);

  if (now.payment === "paid_needs_refund")
    return (
      <Message title="Буцаалт шаардлагатай">
        <p>Төлбөр орсон боловч бараа дууссан байна. Бид тантай холбогдож мөнгийг тань буцаана.</p>
        <p>Захиалгын дугаар: {number}</p>
      </Message>
    );
  if (now.payment === "amount_mismatch")
    return (
      <Message title="Төлбөрийг шалгаж байна">
        <p>Төлсөн дүн захиалгын дүнтэй зөрсөн тул бид гараар шалгана. Захиалгын дугаар: {number}</p>
      </Message>
    );
  if (now.order !== "pending" || now.payment === "create_failed")
    return (
      <Message title={now.payment === "create_failed" ? "Нэхэмжлэх үүсгэж чадсангүй" : "Захиалга цуцлагдсан"}>
        <p>Бараа нөөцөд буцсан. Сагс тань хэвээр байгаа.</p>
        {now.payment !== "create_failed" && (
          <p>Төлбөрийн хугацаа дууссан эсвэл захиалгыг цуцалсан. Хэрэв та аль хэдийн төлсөн бол бид шалгана: бараа байвал захиалга баталгаажиж, дууссан бол мөнгийг буцаана.</p>
        )}
        <Link href="/cart" className={cn(buttonVariants(), "h-11 rounded-full px-6")}>
          Сагс руу буцах
        </Link>
      </Message>
    );

  return (
    <div className={card}>
      <p className="text-muted-foreground text-sm">Захиалга {number}</p>
      <p className="font-heading mt-1 text-4xl tabular-nums">{formatMnt(totalMnt)}</p>
      {left !== null && (
        <p className="text-muted-foreground mt-2 text-sm">
          Бараа хадгалах хугацаа: <span className="text-foreground font-medium tabular-nums">{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</span>
        </p>
      )}

      {now.payment === "open" && qrImage ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- Verify-ээс base64-оор ирдэг */}
          <img src={`data:image/png;base64,${qrImage}`} alt="QPay QR код" className="mx-auto mt-5 size-60 rounded-xl border bg-white p-2" />
          <p className="mt-3 text-sm">Банкны аппаараа QR уншуулна уу.</p>
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {urls.filter((u) => safeLink(u.link)).map((u) => (
              <li key={u.name}>
                <a href={u.link} className="hover:border-foreground/40 flex h-full flex-col items-center gap-1.5 rounded-xl border p-2 text-[0.7rem] leading-tight">
                  {u.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- QPay-ийн банкны лого
                    <img src={u.logo} alt="" className="size-9 rounded-lg" />
                  ) : (
                    <span className="bg-secondary grid size-9 place-items-center rounded-lg font-medium">{u.name.slice(0, 1)}</span>
                  )}
                  {u.name}
                </a>
              </li>
            ))}
          </ul>
          <p className="bg-secondary mt-5 rounded-xl p-3 text-xs">
            Банкны апп дээр хүлээн авагч <strong>«БАТУ МАЙНД»</strong> гэж харагдана. Энэ нь манай төлбөрийн үйлчилгээ үзүүлэгч Verify.MN тул хэвийн.
          </p>
        </>
      ) : (
        <p className="text-muted-foreground mt-8 flex items-center justify-center gap-2 text-sm">
          <Loader2Icon className="size-4 animate-spin" /> Нэхэмжлэх үүсгэж байна…
        </p>
      )}

      <div className="mt-5 flex flex-col gap-2">
        <Button
          size="lg"
          className="h-11 rounded-full"
          disabled={busy}
          onClick={() =>
            startBusy(async () => {
              const next = await refresh();
              if (next?.payment !== "paid") toast("Төлбөр хараахан баталгаажаагүй байна");
            })
          }
        >
          Төлбөр шалгах
        </Button>
        <Button variant="ghost" className="rounded-full" disabled={busy} onClick={() => startBusy(() => cancelOrder(orderId))}>
          Захиалга цуцлах
        </Button>
      </div>

      {mock && (
        <div className="border-caramel mt-5 rounded-xl border border-dashed p-3">
          <p className="text-muted-foreground text-xs">Туршилтын горим: мөнгө шилжихгүй.</p>
          <Button
            variant="outline"
            className="mt-2 rounded-full"
            disabled={busy || now.payment !== "open"}
            onClick={() =>
              startBusy(async () => {
                await simulatePayment(orderId);
                await refresh();
              })
            }
          >
            Төлсөн гэж дуурайх
          </Button>
        </div>
      )}
    </div>
  );
}
