import { Suspense } from "react";
import { getCartLines, getWishlistSlugs } from "@/server/cart-data";
import { HydrateStore } from "./store";

/** Session-ий сагс, wishlist-ийг static хуудсыг саатуулахгүйгээр stream хийнэ. */
export function SessionStore() {
  return (
    <Suspense>
      <Session />
    </Suspense>
  );
}

async function Session() {
  const [cart, wishlist] = await Promise.all([getCartLines(), getWishlistSlugs()]);
  return <HydrateStore cart={cart} wishlist={wishlist} />;
}
