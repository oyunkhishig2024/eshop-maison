"use client";

import { HeartIcon, ScaleIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "./store";

export function WishlistButton({ slug, name, className }: { slug: string; name: string; className?: string }) {
  const { wishlist, toggleWishlist, ready } = useStore();
  const saved = wishlist.includes(slug);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`${name}: ${saved ? "хадгалснаас хасах" : "хадгалах"}`}
      disabled={!ready}
      onClick={() => toggleWishlist(slug)}
      className={cn("bg-background/85 hover:bg-background z-10 grid size-9 shrink-0 place-items-center rounded-full backdrop-blur transition-colors", className)}
    >
      <HeartIcon className={cn("size-4", saved && "fill-caramel text-caramel")} />
    </button>
  );
}

export function CompareToggle({ slug, name, className }: { slug: string; name: string; className?: string }) {
  const { compare, toggleCompare } = useStore();
  const on = compare.includes(slug);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${name}: харьцуулах`}
      onClick={() => toggleCompare(slug)}
      className={cn(
        "z-10 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.7rem] font-medium backdrop-blur transition-colors",
        on ? "bg-primary text-primary-foreground" : "bg-background/85 hover:bg-background",
        className,
      )}
    >
      <ScaleIcon className="size-3.5" />
      {on ? "Харьцуулж буй" : "Харьцуулах"}
    </button>
  );
}
