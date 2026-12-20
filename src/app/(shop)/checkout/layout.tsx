import type { Metadata } from "next";

// Захиалгын урсгал хайлтад орохгүй. Эрхийг хуудас бүр өөрөө шалгана.
export const metadata: Metadata = { robots: { index: false } };

export default function CheckoutLayout({ children }: LayoutProps<"/checkout">) {
  return children;
}
