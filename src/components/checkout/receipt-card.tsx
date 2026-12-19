"use client";

import { useEffect, useRef, useState } from "react";
import { issueMyReceipt } from "@/server/checkout";

type Result = Awaited<ReturnType<typeof issueMyReceipt>>;

/**
 * eBarimt баримт гаргаж, сугалааны дугаар болон QR өгөгдлийг НЭГ УДАА харуулна.
 * Verify.MN-ийн журмаар эдгээрийг манай систем хадгалахгүй, давтан хүсэхэд ирэхгүй.
 */
export function ReceiptCard({ orderId }: { orderId: number }) {
  const [result, setResult] = useState<Result | "loading" | "error">("loading");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    issueMyReceipt(orderId).then(setResult, () => setResult("error"));
  }, [orderId]);

  if (result === "loading") return <Shell>Баримт гаргаж байна…</Shell>;
  if (result === "error") return <Shell>Баримт гаргаж чадсангүй. Бид дараа нь автоматаар дахин оролдоно.</Shell>;
  if (result.state === "disabled" || result.state === "not_needed" || result.state === "waiting") return null;
  if (result.lottery || result.qrData) {
    return (
      <Shell>
        <p className="font-medium">eBarimt баримт гарлаа</p>
        {result.lottery && (
          <p className="mt-2">
            Сугалааны дугаар: <span className="font-mono text-base font-semibold tracking-wider">{result.lottery}</span>
          </p>
        )}
        {result.qrData && <p className="text-muted-foreground mt-2 text-xs break-all">QR өгөгдөл: {result.qrData}</p>}
        <p className="text-muted-foreground mt-3 text-xs">Эдгээрийг дахин харуулахгүй тул одоо хадгалж аваарай (дэлгэцийн зураг авч болно).</p>
      </Shell>
    );
  }
  if (result.state === "issued") return <Shell>eBarimt баримт өмнө нь гарсан. Сугалааны дугаарыг дахин харуулахгүй.</Shell>;
  if (result.state === "failed") return <Shell>Баримт гаргаж чадсангүй. Бид дахин оролдоно.</Shell>;
  return <Shell>Баримт гаргаж байна. Хэдэн минутын дараа автоматаар гарна.</Shell>;
}

const Shell = ({ children }: { children: React.ReactNode }) => (
  <section role="status" aria-live="polite" className="bg-card mt-6 rounded-2xl border p-5 text-sm">
    {children}
  </section>
);
