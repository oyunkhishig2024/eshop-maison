export { cn } from "cn";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 6000 -> "6,000₮" */
export const formatMnt = (mnt: number | bigint) => `${number.format(mnt)}₮`;

// Server, client хоёрт ижил гарахын тулд locale өгөгдлөөс үл хамааран өөрсдөө угсарна.
const ulaanbaatar = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Ulaanbaatar" });

/** ISO огноо -> "2026.12.17" (Улаанбаатарын цагаар) */
export const formatDate = (d: string | Date) => ulaanbaatar.format(new Date(d)).replaceAll("-", ".");

const ulaanbaatarTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Ulaanbaatar" });

/** ISO огноо -> "2026.12.17 14:05" (Улаанбаатарын цагаар) */
export const formatDateTime = (d: string | Date) => `${formatDate(d)} ${ulaanbaatarTime.format(new Date(d))}`;
