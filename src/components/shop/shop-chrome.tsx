import { Suspense } from "react";
import { StylistProvider } from "@/components/stylist/stylist-provider";
import { env } from "@/lib/env";
import { stylistMode } from "@/server/stylist-mode";
import { getCatalog } from "@/server/catalog";
import { CartSheet } from "./cart";
import { CompareTray } from "./compare";
import { SessionStore } from "./session-store";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { StoreProvider } from "./store";

/** Дэлгүүрийн бүрхүүл: (shop) layout болон 404 хуудас хоёулаа хэрэглэнэ. */
export async function ShopChrome({ children }: { children: React.ReactNode }) {
  // Идэвхтэй каталог бүхэлдээ client рүү очно (шууд хайлт, сагс, харьцуулалт). Хэдэн зуун бараанаас хэтэрвэл server талд шилжүүлнэ.
  return (
    <StoreProvider catalog={await getCatalog()}>
      <StylistProvider mode={stylistMode()}>
        <SessionStore />
        {env.DEMO_MODE && (
          <p role="note" className="bg-foreground text-background px-4 py-2 text-center text-xs">
            Туршилтын дэлгүүр: төлбөр авахгүй, захиалга хүргэгдэхгүй. Бодит хаяг, утасны дугаараа бүү оруулаарай.
          </p>
        )}
        <SiteHeader />
        {children}
        <SiteFooter />
        <CartSheet />
        {/* usePathname: зарим route path-аа зөвхөн хүсэлтийн үед мэднэ */}
        <Suspense>
          <CompareTray />
        </Suspense>
      </StylistProvider>
    </StoreProvider>
  );
}
