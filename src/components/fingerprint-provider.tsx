"use client";

import { FingerprintProvider } from "@fingerprint/react";

const apiKey = process.env.NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY;
const region = (process.env.NEXT_PUBLIC_FINGERPRINT_REGION ?? "ap") as "us" | "eu" | "ap";

/** Апп-д нэг удаа. Таних хүсэлтийг зөвхөн `useVisitorData({ immediate: false }).getData()` илгээнэ. */
export function FingerprintClientProvider({ children }: { children: React.ReactNode }) {
  // Түлхүүргүй орчинд (CI, шинэ clone) апп хэвийн ажиллана.
  if (!apiKey) return children;
  return (
    <FingerprintProvider apiKey={apiKey} region={region}>
      {children}
    </FingerprintProvider>
  );
}
