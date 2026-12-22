import { VAT_PAYER } from "@/lib/vat";
import Link from "next/link";
import { STORE_NAME } from "@/lib/constants";
import { LEGAL_DOCS, LEGAL_SLUGS } from "@/lib/legal";
import { NAV_LINKS } from "@/lib/nav";
import { Logo } from "./logo";

const COLUMNS = [
  { title: "Дэлгүүр", links: NAV_LINKS },
  {
    title: "Бүртгэл",
    links: [
      { href: "/account", label: "Миний бүртгэл" },
      { href: "/account/orders", label: "Миний захиалга" },
      { href: "/wishlist", label: "Хадгалсан бараа" },
      { href: "/cart", label: "Сагс" },
    ],
  },
  { title: "Тусламж, нөхцөл", links: LEGAL_SLUGS.map((s) => ({ href: `/legal/${s}`, label: LEGAL_DOCS[s].title })) },
];

// `dark` class нь footer-ийг хоёр theme-д хоёуланд нь бараан байлгана.
export function SiteFooter() {
  return (
    <footer className="dark bg-background text-foreground mt-24 border-t">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 sm:grid-cols-2 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-4">
          <Logo />
          <p className="text-muted-foreground max-w-xs text-sm">Тавилга, керамик, нэхмэл эдлэл, ноосон хувцас. Амьдралд удаан үлдэхээр сонгосон.</p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} className="space-y-4 text-sm">
            <p className="font-medium">{col.title}</p>
            <ul className="text-muted-foreground space-y-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-foreground transition-colors">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <div className="text-muted-foreground mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs sm:flex-row sm:justify-between sm:px-6">
          <p>© 2026 {STORE_NAME}. Бүх эрх хуулиар хамгаалагдсан.</p>
          <p>QPay-ээр төлнө · Үнэ төгрөгөөр{VAT_PAYER ? ", НӨАТ багтсан" : ""}</p>
        </div>
      </div>
    </footer>
  );
}
