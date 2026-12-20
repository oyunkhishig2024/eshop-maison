"use client";

import { ArrowRightIcon, ScanSearchIcon, SearchIcon, SparklesIcon } from "lucide-react";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { searchItems, toSearchItem } from "@/lib/catalog";
import { useStylist } from "@/components/stylist/stylist-provider";
import { cn, formatMnt } from "@/lib/utils";
import { useCatalog } from "./store";

const POPULAR = ["Гэрэл", "Ноосон", "Ваар", "Букле", "Травертин"];

const row = "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm outline-none data-active:bg-muted hover:bg-muted";
const heading = "px-2.5 pt-1 pb-2 text-[0.7rem] tracking-wider text-muted-foreground uppercase";

/**
 * Header-ийн хайлт, бичих явцад санал гаргана (combobox). `inline` нь mobile sheet дотор панелийг урсгалд нь зурна.
 * Илгээхэд /products?q=… руу очно.
 */
export function SearchBox({ inline, autoFocus, onDone, className, visual }: { inline?: boolean; autoFocus?: boolean; onDone?: () => void; className?: string; visual?: boolean }) {
  const id = useId();
  const { enabled: stylist, ask } = useStylist();
  const { products, categories } = useCatalog();
  const index = useMemo(() => products.map(toSearchItem), [products]);
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);

  const term = q.trim();
  const productHits = term ? searchItems(term, index).slice(0, 5) : [];
  const categoryHits = term ? categories.filter((c) => c.name.toLocaleLowerCase("mn").includes(term.toLocaleLowerCase("mn"))) : [];
  const tools = Number(stylist) + Number(!!visual);
  const count = term ? productHits.length + categoryHits.length + 1 : POPULAR.length + tools;
  const open = inline || focused;

  const done = () => {
    setFocused(false);
    setActive(-1);
    (document.activeElement as HTMLElement | null)?.blur();
    onDone?.();
  };

  // Сонголтуудыг зурагдах дарааллаар нь дугаарлана; Enter идэвхтэйг нь дарна.
  let n = 0;
  const option = () => {
    const i = n++;
    return {
      id: `${id}-${i}`,
      role: "option",
      "aria-selected": active === i,
      "data-active": active === i ? "" : undefined,
      onMouseEnter: () => setActive(i),
    } as const;
  };

  return (
    <div className={cn("relative", className)} onFocus={() => setFocused(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}>
      <Form action="/products" onSubmit={done} className="bg-card focus-within:ring-ring/30 flex h-10 items-center gap-2 rounded-full border pr-4 pl-4 text-sm focus-within:ring-3">
        <SearchIcon className="text-muted-foreground size-4 shrink-0" />
        <input
          name="q"
          type="search"
          value={q}
          maxLength={100}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Гэрэл, цамц, ваар…"
          aria-label="Бараа хайх"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value);
            setFocused(true);
            setActive(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const delta = e.key === "ArrowDown" ? 1 : -1;
              setActive((a) => ((a + 1 + delta + count + 1) % (count + 1)) - 1); // -1 (input)-ээр тойрно
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              document.getElementById(`${id}-${active}`)?.click();
            } else if (e.key === "Escape") {
              setFocused(false);
            }
          }}
          className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </Form>

      {open && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label="Хайлтын санал"
          className={cn(
            "space-y-4 p-2",
            !inline && "bg-popover shadow-foreground/5 absolute top-full right-0 z-50 mt-2 w-[26rem] rounded-2xl border shadow-xl",
            inline && "mt-4 px-0",
          )}
        >
          {term ? (
            <>
              {productHits.length > 0 ? (
                <div>
                  <p className={heading}>Бараа</p>
                  {productHits.map((p) => (
                    <Link key={p.slug} href={`/products/${p.slug}`} onClick={done} className={row} {...option()}>
                      <Image src={p.image} alt="" width={40} height={50} className="bg-muted h-12.5 w-10 rounded-md object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="text-muted-foreground block text-xs">{p.categoryName}</span>
                      </span>
                      <span className="text-sm">{formatMnt(p.priceMnt)}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="px-2.5 py-3 text-sm">
                  <p className="font-medium">«{term}» олдсонгүй</p>
                  <p className="text-muted-foreground mt-1">Илүү ерөнхий үгээр хайж үзээрэй.</p>
                </div>
              )}
              {categoryHits.length > 0 && (
                <div>
                  <p className={heading}>Ангилал</p>
                  {categoryHits.map((c) => (
                    <Link key={c.slug} href={`/categories/${c.slug}`} onClick={done} className={row} {...option()}>
                      {c.name}
                      <ArrowRightIcon className="text-muted-foreground ml-auto size-4" />
                    </Link>
                  ))}
                </div>
              )}
              <Link href={`/products?q=${encodeURIComponent(term)}`} onClick={done} className={cn(row, "border-t pt-3 font-medium")} {...option()}>
                «{term}» хайлтын бүх үр дүн
                <ArrowRightIcon className="ml-auto size-4" />
              </Link>
            </>
          ) : (
            <div>
              <p className={heading}>Их хайдаг</p>
              <div className="flex flex-wrap gap-2 px-2.5 pb-1">
                {POPULAR.map((p) => (
                  <Link
                    key={p}
                    href={`/products?q=${encodeURIComponent(p)}`}
                    onClick={done}
                    className="hover:bg-muted data-active:bg-muted rounded-full border px-3 py-1.5 text-xs outline-none"
                    {...option()}
                  >
                    {p}
                  </Link>
                ))}
              </div>
              {tools > 0 && (
                <div className="mt-3 border-t pt-3">
                  {stylist && (
                    <button
                      type="button"
                      onClick={() => {
                        done();
                        ask();
                      }}
                      className={row}
                      {...option()}
                    >
                      <SparklesIcon className="text-caramel size-4" /> Stylist-аас асуух
                    </button>
                  )}
                  {visual && (
                    <Link href="/visual-search" onClick={done} className={row} {...option()}>
                      <ScanSearchIcon className="text-caramel size-4" /> Зургаар хайх
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
