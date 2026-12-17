"use client";

import { SlidersHorizontalIcon, StarIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PRICE_RANGES, RATINGS, SORTS } from "@/lib/catalog";
import type { Facets, Filters } from "@/lib/listing";

const check = "size-4 shrink-0 rounded accent-primary";

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t pt-5 first:border-t-0 first:pt-0">
      <legend className="text-muted-foreground float-left mb-3 w-full text-[0.7rem] font-medium tracking-wider uppercase">{title}</legend>
      <div className="clear-left">{children}</div>
    </fieldset>
  );
}

/**
 * Filter-ууд URL-д амьдарна. Form нь uncontrolled: өөрчлөлт бүрд FormData-г URL болгоно.
 * URL өөр газраас өөрчлөгдвөл (chip хасах, «бүгдийг арилгах», back) server-ийн шинэ утга руу reset хийнэ.
 */
export function FilterForm({ filters, facets, fixedCategory }: { filters: Filters; facets: Facets; fixedCategory?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const signature = JSON.stringify(filters);

  useEffect(() => formRef.current?.reset(), [signature]);

  const update = (form: HTMLFormElement) => {
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (v) params.append(k, String(v));
    startTransition(() => router.replace(`${pathname}?${params}`, { scroll: false }));
  };

  return (
    <form
      ref={formRef}
      aria-label="Шүүлтүүр"
      aria-busy={pending}
      onChange={(e) => update(e.currentTarget)}
      onSubmit={(e) => {
        e.preventDefault();
        update(e.currentTarget);
      }}
      className="space-y-5 text-sm transition-opacity aria-busy:opacity-60"
    >
      {filters.q && <input type="hidden" name="q" value={filters.q} />}
      {filters.sort !== "featured" && <input type="hidden" name="sort" value={filters.sort} />}

      {!fixedCategory && (
        <Group title="Ангилал">
          <div className="space-y-2.5">
            {facets.categories.map((c) => (
              <label key={c.slug} className="flex cursor-pointer items-center gap-2.5">
                <input type="checkbox" name="category" value={c.slug} defaultChecked={filters.category.includes(c.slug)} className={check} />
                {c.name}
                <span className="text-muted-foreground ml-auto text-xs tabular-nums">{c.count}</span>
              </label>
            ))}
          </div>
        </Group>
      )}

      <Group title="Үнэ">
        <div className="space-y-2.5">
          {PRICE_RANGES.map(([value, label]) => (
            <label key={value} className="flex cursor-pointer items-center gap-2.5">
              <input type="radio" name="price" value={value} defaultChecked={filters.price === value} className={check} />
              {label}
            </label>
          ))}
          <label className="text-muted-foreground flex cursor-pointer items-center gap-2.5">
            <input type="radio" name="price" value="" defaultChecked={!filters.price} className={check} />
            Бүх үнэ
          </label>
        </div>
      </Group>

      {facets.colors.length > 0 && (
        <Group title="Өнгө">
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => (
              <label key={c.name} title={c.name} className="cursor-pointer">
                <input type="checkbox" name="color" value={c.name} defaultChecked={filters.color.includes(c.name)} className="peer sr-only" />
                <span
                  className="ring-border ring-offset-background peer-checked:ring-foreground peer-focus-visible:ring-ring block size-8 rounded-full ring-1 ring-offset-2 peer-checked:ring-2 peer-focus-visible:ring-2"
                  style={{ background: c.hex }}
                />
                <span className="sr-only">{c.name}</span>
              </label>
            ))}
          </div>
        </Group>
      )}

      {facets.sizes.length > 0 && (
        <Group title="Размер">
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <label key={s} className="cursor-pointer">
                <input type="checkbox" name="size" value={s} defaultChecked={filters.size.includes(s)} className="peer sr-only" />
                <span className="peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:ring-ring grid h-9 min-w-11 place-items-center rounded-full border px-3 text-xs peer-focus-visible:ring-2">
                  {s}
                </span>
              </label>
            ))}
          </div>
        </Group>
      )}

      <Group title="Үнэлгээ">
        <div className="space-y-2.5">
          {RATINGS.map((r) => (
            <label key={r} className="flex cursor-pointer items-center gap-2.5">
              <input type="radio" name="rating" value={r} defaultChecked={filters.rating === r} className={check} />
              <StarIcon className="fill-caramel text-caramel size-3.5" /> {r} ба түүнээс дээш
            </label>
          ))}
          <label className="text-muted-foreground flex cursor-pointer items-center gap-2.5">
            <input type="radio" name="rating" value="" defaultChecked={!filters.rating} className={check} />
            Бүх үнэлгээ
          </label>
        </div>
      </Group>

      <Group title="Нөөц">
        <label className="flex cursor-pointer items-center gap-2.5">
          <input type="checkbox" name="inStock" value="1" defaultChecked={filters.inStock} className={check} />
          Зөвхөн бэлэн байгаа
        </label>
      </Group>
    </form>
  );
}

export function MobileFilters({ count, active, children }: { count: number; active: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" className="h-10 rounded-full px-4 lg:hidden" />}>
        <SlidersHorizontalIcon /> Шүүх {active > 0 && <span className="bg-foreground text-background rounded-full px-1.5 text-[0.65rem]">{active}</span>}
      </SheetTrigger>
      <SheetContent side="left" className="w-full gap-0 sm:max-w-sm">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="font-heading text-2xl font-normal">Шүүлтүүр</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
        <SheetFooter className="border-t px-6 py-4">
          <Button size="lg" className="h-12 rounded-full" onClick={() => setOpen(false)}>
            {count} бараа харах
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground hidden sm:inline">Эрэмбэлэх</span>
      <select
        aria-label="Эрэмбэлэх"
        value={value}
        onChange={(e) => {
          const params = new URLSearchParams(searchParams);
          params.delete("page");
          if (e.target.value === "featured") params.delete("sort");
          else params.set("sort", e.target.value);
          router.replace(`${pathname}?${params}`, { scroll: false });
        }}
        className="bg-card focus-visible:ring-ring/30 h-10 cursor-pointer rounded-full border pr-8 pl-4 text-sm outline-none focus-visible:ring-3"
      >
        {SORTS.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
