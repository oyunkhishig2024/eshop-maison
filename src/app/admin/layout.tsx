import type { Metadata } from "next";
import { STORE_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: { default: `${STORE_NAME} Админ`, template: `%s · ${STORE_NAME} Админ` },
  robots: { index: false },
};

// Layout эрх хамгаалахгүй: админ хуудас бүр requireAdmin()-ийг өөрөө дуудна.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <div className="flex-1">{children}</div>;
}
