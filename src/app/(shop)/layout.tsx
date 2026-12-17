import { ShopChrome } from "@/components/shop/shop-chrome";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <ShopChrome>
      <main className="flex-1">{children}</main>
    </ShopChrome>
  );
}
