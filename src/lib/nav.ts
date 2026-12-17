import { GIFTS_UNDER_MNT } from "@/lib/constants";
import { formatMnt } from "@/lib/utils";

export const GIFTS_HREF = `/products?price=0-${GIFTS_UNDER_MNT}`;
export const GIFTS_LABEL = `${formatMnt(GIFTS_UNDER_MNT)} хүртэлх бэлэг`;

export const SHOP_LINKS = [
  { href: "/products", label: "Бүх бараа" },
  { href: "/products?sort=newest", label: "Шинэ" },
  { href: GIFTS_HREF, label: GIFTS_LABEL },
];

export const NAV_LINKS = [...SHOP_LINKS, { href: "/compare", label: "Харьцуулах" }];
