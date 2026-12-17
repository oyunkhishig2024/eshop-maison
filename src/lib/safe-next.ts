const BASE = "http://site.invalid";

/**
 * `?next=` зөвхөн сайт доторх path байна. Браузерын адил URL-аар задалж шалгана:
 * `//host`, `/\host`, `/<tab>/host` бүгд гадны сайт болж хувирдаг.
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next?.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return null;
  }
  const path = url.pathname + url.search + url.hash;
  return url.origin === BASE && !path.startsWith("//") ? path : null;
}
