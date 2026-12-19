import "server-only";
import { env } from "@/lib/env";

/** Зөвхөн манай ImageKit endpoint, эсвэл seed-ийн /images/ зам. */
export function isMediaUrl(url: string) {
  if (/^\/images\/[\w.-]+$/.test(url)) return true;
  const endpoint = env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");
  return !!endpoint && url.startsWith(`${endpoint}/`) && !/[\s<>"']/.test(url);
}
