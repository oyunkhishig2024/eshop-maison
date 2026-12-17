"use client";

import Link from "next/link";
import { createContext, use, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cartDetails, lineKey, MAX_COMPARE, type CartLine } from "@/lib/cart";
import type { Catalog, Product } from "@/lib/catalog";
import * as cartActions from "@/server/cart";

// Сагс, wishlist нь server-ийн төлөв: UI шууд шинэчлэгдээд, action-ийн хариуг авна (алдаа бол буцаана).
// Харьцуулах жагсаалт зөвхөн энэ browser-т (localStorage).

type Store = {
  catalog: Catalog & { getProduct: (slug: string) => Product | undefined };
  cart: CartLine[];
  /**
   * Session-ий сагс/wishlist орж иртэл false: хуудсууд «хоосон» гэж андуурч харуулахгүй, skeleton харуулна.
   * Нэмэх, хадгалах товчнууд ч идэвхгүй: эс бөгөөс хожуу ирсэн хуучин төлөв дөнгөж нэмснийг дарж бичнэ.
   */
  ready: boolean;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (line: CartLine) => void;
  setQty: (key: string, qty: number) => void;
  removeLine: (key: string) => void;
  wishlist: string[];
  toggleWishlist: (slug: string) => void;
  compare: string[];
  toggleCompare: (slug: string) => void;
  clearCompare: () => void;
  hydrate: (cart: CartLine[], wishlist: string[]) => void;
};

const StoreContext = createContext<Store | null>(null);
const COMPARE_KEY = "compare";

export function StoreProvider({ catalog, children }: { catalog: Catalog; children: React.ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [compare, setCompare] = useState<string[]>([]);
  const getProduct = (slug: string) => catalog.products.find((p) => p.slug === slug);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(COMPARE_KEY) ?? "[]");
      // Устсан, нуугдсан барааг хаяна: эс бөгөөс харагдахгүй мөртөө 4-ийн хязгаарыг эзэлнэ.
      const slugs = Array.isArray(saved) ? saved.filter((v): v is string => typeof v === "string" && !!getProduct(v)) : [];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage-оос нэг удаагийн сэргээлт
      setCompare(slugs.slice(0, MAX_COMPARE));
    } catch {
      // эвдэрсэн утга: хоосноор эхэлнэ
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- зөвхөн mount дээр
  }, []);
  // Өөрчлөх үедээ хадгална (effect-ээр хийвэл mount дээр хадгалсан жагсаалтыг дарна).
  const saveCompare = (next: string[]) => {
    setCompare(next);
    localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
  };

  /** `next`-ийг шууд харуулаад server-ийн хариуг авна. */
  function syncCart(next: CartLine[], action: () => Promise<cartActions.CartResult>, after?: (lines: CartLine[]) => void) {
    const before = cart;
    setCart(next);
    const fail = (description?: string) => {
      setCart(before);
      toast.error("Сагсыг шинэчилж чадсангүй", { description });
    };
    action().then(
      (res) => {
        if (!res.ok) return fail(res.error);
        setCart(res.lines);
        after?.(res.lines);
      },
      () => fail("Дахин оролдоно уу."),
    );
  }
  const lineOf = (key: string) => cart.find((l) => lineKey(l) === key);

  const store: Store = {
    catalog: { ...catalog, getProduct },
    cart,
    ready,
    cartOpen,
    setCartOpen,
    addToCart(line) {
      const key = lineKey(line);
      const wanted = (lineOf(key)?.qty ?? 0) + line.qty;
      const next = lineOf(key) ? cart.map((l) => (lineKey(l) === key ? { ...l, qty: wanted } : l)) : [...cart, line];
      syncCart(
        next,
        () => cartActions.addToCart(line),
        (lines) => {
          const got = lines.find((l) => lineKey(l) === key)?.qty ?? 0;
          if (got < wanted) toast.info(`Нөөцөд ${got} ширхэг л байна`, { description: getProduct(line.slug)?.name });
        },
      );
      setCartOpen(true);
    },
    setQty(key, qty) {
      const line = lineOf(key);
      if (!line || qty < 1) return;
      syncCart(cart.map((l) => (lineKey(l) === key ? { ...l, qty } : l)), () => cartActions.setCartQty({ ...line, qty }));
    },
    removeLine(key) {
      const line = lineOf(key);
      if (line) syncCart(cart.filter((l) => lineKey(l) !== key), () => cartActions.setCartQty({ ...line, qty: 0 }));
    },
    wishlist,
    toggleWishlist(slug) {
      const saved = wishlist.includes(slug);
      const before = wishlist;
      setWishlist(saved ? wishlist.filter((s) => s !== slug) : [...wishlist, slug]);
      cartActions.toggleWishlist(slug).then(
        (now) => {
          if (now === null) {
            setWishlist(before);
            const next = encodeURIComponent(location.pathname + location.search);
            return void toast("Хадгалахын тулд нэвтэрнэ үү", {
              action: (
                <Link href={`/auth/sign-in?next=${next}`} className="ml-auto text-sm font-medium underline underline-offset-4">
                  Нэвтрэх
                </Link>
              ),
            });
          }
          toast(now ? "Хадгалсан жагсаалтад нэмлээ" : "Хадгалсан жагсаалтаас хаслаа", { description: getProduct(slug)?.name });
        },
        () => {
          setWishlist(before);
          toast.error("Хадгалсан жагсаалтыг шинэчилж чадсангүй");
        },
      );
    },
    compare,
    toggleCompare(slug) {
      if (compare.includes(slug)) return saveCompare(compare.filter((s) => s !== slug));
      if (compare.length >= MAX_COMPARE) return void toast(`Дээд тал нь ${MAX_COMPARE} бараа харьцуулна`);
      saveCompare([...compare, slug]);
    },
    clearCompare: () => saveCompare([]),
    hydrate(nextCart, nextWishlist) {
      setCart(nextCart);
      setWishlist(nextWishlist);
      setReady(true);
    },
  };

  return <StoreContext value={store}>{children}</StoreContext>;
}

/** Session-ий сагс, wishlist-ийг store-д өгнө (SessionStore дотроос). */
export function HydrateStore({ cart, wishlist }: { cart: CartLine[]; wishlist: string[] }) {
  const { hydrate } = useStore();
  // Зөвхөн server-ээс шинэ өгөгдөл ирэхэд. Activity хуудсыг дахин харуулахад effect дахин ажилладаг тул
  // хуучин утгаар client-ийн шинэ төлөвийг дарахгүйн тулд ref-ээр шалгана.
  const seen = useRef<CartLine[]>(null);
  useEffect(() => {
    if (seen.current === cart) return;
    seen.current = cart;
    hydrate(cart, wishlist);
  }, [cart, wishlist, hydrate]);
  return null;
}

export function useStore() {
  const store = use(StoreContext);
  if (!store) throw new Error("useStore must be used inside <StoreProvider>");
  return store;
}

export const useCatalog = () => useStore().catalog;

export function useCartDetails() {
  const { cart, catalog } = useStore();
  return cartDetails(cart, catalog.products);
}
