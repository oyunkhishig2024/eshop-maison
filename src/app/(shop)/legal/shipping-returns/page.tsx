import type { Metadata } from "next";
import { LegalDocument } from "@/components/shop/legal-document";
import { LEGAL_DOCS } from "@/lib/legal";

const doc = LEGAL_DOCS["shipping-returns"];

// Тусдаа статик route: өөр /legal/* зам жинхэнэ 404 статус буцаана.
export const metadata: Metadata = { title: doc.title, description: doc.summary, alternates: { canonical: "/legal/shipping-returns" } };

export default function Page() {
  return <LegalDocument slug="shipping-returns" />;
}
