import type { Metadata } from "next";
import { Geist, Geist_Mono, Literata } from "next/font/google";
import { FingerprintClientProvider } from "@/components/fingerprint-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { STORE_NAME, STORE_TAGLINE } from "@/lib/constants";
import "./globals.css";

// Монгол кирилл (Ө, Ү) cyrillic-ext дотор байдаг. next/font зөвхөн literal утга авдаг.
const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const serif = Literata({ variable: "--font-serif", subsets: ["latin", "cyrillic", "cyrillic-ext"], style: ["normal", "italic"], axes: ["opsz"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: { default: STORE_NAME, template: `%s · ${STORE_NAME}` },
  description: STORE_TAGLINE,
  openGraph: {
    type: "website",
    siteName: STORE_NAME,
    locale: "mn_MN",
    title: STORE_NAME,
    description: STORE_TAGLINE,
    images: [{ url: "/videos/hero-day-night-poster.jpg", alt: STORE_NAME }],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="mn" className={`${sans.variable} ${mono.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <FingerprintClientProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </FingerprintClientProvider>
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
