export { cn } from "cn";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 6000 -> "6,000₮" */
export const formatMnt = (mnt: number | bigint) => `${number.format(mnt)}₮`;

// Server, client хоёрт ижил гарахын тулд locale өгөгдлөөс үл хамааран өөрсдөө угсарна.
const ulaanbaatar = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Ulaanbaatar" });

/** ISO огноо -> "2026.12.17" (Улаанбаатарын цагаар) */
export const formatDate = (d: string | Date) => ulaanbaatar.format(new Date(d)).replaceAll("-", ".");
