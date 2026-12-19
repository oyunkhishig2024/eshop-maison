"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Color, ProductStatus } from "@/db/schema";
import type { ProductInput } from "@/lib/product-input";
import { slugify } from "@/lib/slug";
import { cn, formatMnt } from "@/lib/utils";
import { draftDescriptionAction, saveProductAction, setProductStatusAction } from "@/server/product-actions";
import { MediaUploader, type MediaItem } from "./media-uploader";

type Row = { key: string; id?: number; sku: string; color: string; size: string; price: string; compareAt: string; stock: string; expectedStock: number | null; threshold: string };

export type EditorProduct = {
  id?: number;
  version?: string;
  name: string;
  slug: string;
  description: string;
  highlights: string[];
  categoryId: number | null;
  brand: string;
  tags: string[];
  specs: [string, string][];
  colors: Color[];
  status: ProductStatus;
  seoTitle: string;
  seoDescription: string;
  media: { type: "image" | "video"; url: string; alt: string }[];
  variants: { id: number; sku: string; color: string | null; size: string | null; priceMnt: number; compareAtMnt: number | null; stock: number; lowStockThreshold: number }[];
};

const STATUS_LABEL: Record<ProductStatus, string> = { draft: "Ноорог", active: "Нийтлэгдсэн", archived: "Архивласан" };
const key = () => crypto.randomUUID();
const num = (value: string) => (value.trim() === "" ? Number.NaN : Number(value.replaceAll(",", "")));
const field = "border-input bg-background h-8 w-full rounded-lg border px-2 text-sm";

const toRows = (p: EditorProduct): Row[] =>
  p.variants.map((v) => ({ key: key(), id: v.id, sku: v.sku, color: v.color ?? "", size: v.size ?? "", price: String(v.priceMnt), compareAt: v.compareAtMnt ? String(v.compareAtMnt) : "", stock: String(v.stock), expectedStock: v.stock, threshold: String(v.lowStockThreshold) }));

const Section = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section className="bg-card space-y-4 rounded-2xl border p-5">
    <div>
      <h2 className="font-heading text-xl">{title}</h2>
      {hint && <p className="text-muted-foreground text-sm">{hint}</p>}
    </div>
    {children}
  </section>
);

export function ProductEditor({ initial, categories, canDraft }: { initial: EditorProduct; categories: { id: number; name: string }[]; canDraft: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(initial.id !== undefined);
  const [description, setDescription] = useState(initial.description);
  const [highlights, setHighlights] = useState(initial.highlights);
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? categories[0]?.id ?? 0);
  const [brand, setBrand] = useState(initial.brand);
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [specs, setSpecs] = useState(initial.specs);
  const [colors, setColors] = useState(initial.colors);
  const [status, setStatus] = useState(initial.status);
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle);
  const [seoDescription, setSeoDescription] = useState(initial.seoDescription);
  const [media, setMedia] = useState<MediaItem[]>(() => initial.media.map((m) => ({ ...m, key: key() })));
  const [rows, setRows] = useState<Row[]>(() => toRows(initial));
  const [error, setError] = useState<string>();
  // Хадгалах бүрт серверээс ирэх шинэ updatedAt: форм дахин ачаалагдахгүйгээр үргэлжлүүлэн засна.
  const [version, setVersion] = useState(initial.version);

  const payload = useMemo(
    (): ProductInput => ({
      id: initial.id,
      version,
      name,
      slug,
      description,
      highlights: highlights.map((h) => h.trim()).filter(Boolean),
      categoryId,
      brand,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      specs: specs.map(([a, b]): [string, string] => [a.trim(), b.trim()]).filter(([a, b]) => a || b),
      colors: colors.map((c) => ({ name: c.name, hex: c.hex, ...(c.image ? { image: c.image } : {}) })),
      status,
      seoTitle,
      seoDescription,
      media: media.map(({ type, url, alt }) => ({ type, url, alt })),
      variants: rows.map((r) => ({
        id: r.id,
        sku: r.sku,
        color: r.color,
        size: r.size,
        priceMnt: num(r.price),
        compareAtMnt: r.compareAt.trim() === "" ? null : num(r.compareAt),
        stock: num(r.stock),
        expectedStock: r.id === undefined ? null : r.expectedStock,
        lowStockThreshold: num(r.threshold),
      })),
    }),
    [initial.id, version, name, slug, description, highlights, categoryId, brand, tags, specs, colors, status, seoTitle, seoDescription, media, rows],
  );
  // Агуулгын хэлбэр: id, version, expectedStock нь хадгалахад л өөрчлөгддөг тул "өөрчлөлт" гэж тооцохгүй.
  const content = (p: ProductInput) => JSON.stringify({ ...p, id: 0, version: "", variants: p.variants?.map((v) => ({ ...v, id: 0, expectedStock: 0 })) });
  const snapshot = useMemo(() => content(payload), [payload]);
  const [saved, setSaved] = useState(snapshot);
  const dirty = snapshot !== saved;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = (next?: ProductStatus) =>
    start(async () => {
      setError(undefined);
      const sent = next ? { ...payload, status: next } : payload;
      const result = await saveProductAction(sent);
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success("Хадгаллаа.");
      if (initial.id === undefined) return void router.replace(`/admin/products/${result.id}`);
      setVersion(result.version);
      setSaved(content(sent));
      if (next) setStatus(next);
      // Шинэ хувилбар id авч, нөөцийн "хуучин утга" шинэчлэгдэнэ.
      const bySku = new Map(result.variants.map((v) => [v.sku.toLowerCase(), v]));
      setRows((all) => all.map((r) => (bySku.has(r.sku.toLowerCase()) ? { ...r, id: bySku.get(r.sku.toLowerCase())!.id, expectedStock: bySku.get(r.sku.toLowerCase())!.stock } : r)));
    });

  const archive = () =>
    start(async () => {
      if (initial.id === undefined) return;
      const next = status === "archived" ? "draft" : "archived";
      const result = await setProductStatusAction({ id: initial.id, status: next });
      if (!result.ok) return void toast.error(result.error);
      toast.success(next === "draft" ? "Ноорог болголоо." : "Архивласан.");
      setVersion(result.version);
      setStatus(next);
      setSaved((s) => s.replace(/"status":"[a-z]+"/, `"status":"${next}"`));
    });

  const draft = () =>
    start(async () => {
      const result = await draftDescriptionAction({ name, categoryName: categories.find((c) => c.id === categoryId)?.name ?? "", highlights });
      if (!result.ok) return void toast.error(result.error);
      setDescription(result.text);
    });

  const update = (i: number, patch: Partial<Row>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const images = media.filter((m) => m.type === "image");
  const prices = rows.map((r) => num(r.price)).filter((n) => Number.isFinite(n) && n > 0);
  const fromPrice = prices.length ? Math.min(...prices) : 0;
  const total = rows.reduce((n, r) => n + (Number.isFinite(num(r.stock)) ? num(r.stock) : 0), 0);

  return (
    <form
      className="space-y-6 pb-28"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Section title="Үндсэн мэдээлэл">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="p-name">Нэр</Label>
            <Input
              id="p-name"
              value={name}
              maxLength={120}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-slug">Slug (URL)</Label>
            <Input id="p-slug" value={slug} maxLength={80} onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }} />
            <p className="text-muted-foreground text-xs">/products/{slug || "…"}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-status">Төлөв</Label>
            <select id="p-status" className={field} value={status} onChange={(e) => setStatus(e.target.value as ProductStatus)}>
              {(Object.keys(STATUS_LABEL) as ProductStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-category">Ангилал</Label>
            <select id="p-category" className={field} value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-brand">Брэнд</Label>
            <Input id="p-brand" value={brand} maxLength={80} onChange={(e) => setBrand(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="p-tags">Таг (таслалаар)</Label>
            <Input id="p-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="new-arrival, wool" />
          </div>
        </div>
      </Section>

      <Section title="Тайлбар">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="p-desc">Тайлбар</Label>
            {canDraft && (
              <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={pending} onClick={draft}>
                Generate with AI
              </Button>
            )}
          </div>
          <Textarea id="p-desc" rows={5} value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} />
          {canDraft && <p className="text-muted-foreground text-xs">Туршилтын горим: жинхэнэ AI биш, нэр болон онцлогоос загвар бичвэр гаргана.</p>}
        </div>
        <div className="space-y-2">
          <Label>Онцлог (хамгийн ихдээ 8)</Label>
          {highlights.map((h, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label={`Онцлог ${i + 1}`} value={h} maxLength={200} onChange={(e) => setHighlights((all) => all.map((x, j) => (j === i ? e.target.value : x)))} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Онцлог ${i + 1}-ийг хасах`} onClick={() => setHighlights((all) => all.filter((_, j) => j !== i))}>
                <Trash2Icon />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={highlights.length >= 8} onClick={() => setHighlights((all) => [...all, ""])}>
            <PlusIcon /> Онцлог нэмэх
          </Button>
        </div>
      </Section>

      <Section title="Зураг, видео" hint="Файл хөтчөөс ImageKit руу шууд байршина. Дарааллыг сумаар солино.">
        <MediaUploader media={media} onChange={setMedia} />
      </Section>

      <Section title="Өнгө" hint="Өнгөтэй бараанд л. Өнгө бүрт галерейгаас зураг холбож болно.">
        {colors.map((c, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1fr_8rem_1fr_auto]">
            <div className="space-y-1.5">
              <Label htmlFor={`c-name-${i}`}>Нэр</Label>
              <Input id={`c-name-${i}`} value={c.name} maxLength={40} onChange={(e) => setColors((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`c-hex-${i}`}>Код</Label>
              <Input id={`c-hex-${i}`} value={c.hex} maxLength={7} onChange={(e) => setColors((all) => all.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`c-img-${i}`}>Зураг</Label>
              <select id={`c-img-${i}`} className={field} value={c.image ?? ""} onChange={(e) => setColors((all) => all.map((x, j) => (j === i ? { ...x, image: e.target.value || undefined } : x)))}>
                <option value="">Үндсэн зураг</option>
                {images.map((m, n) => (
                  <option key={m.url} value={m.url}>
                    Зураг {n + 1}
                  </option>
                ))}
                {c.image && !images.some((m) => m.url === c.image) && <option value={c.image}>Одоогийн зураг</option>}
              </select>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={`Өнгө ${i + 1}-ийг хасах`} onClick={() => setColors((all) => all.filter((_, j) => j !== i))}>
              <Trash2Icon />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setColors((all) => [...all, { name: "", hex: "#cccccc" }])}>
          <PlusIcon /> Өнгө нэмэх
        </Button>
      </Section>

      <Section title="Хувилбар" hint={`Нийт нөөц: ${total}. Нөөцийг зөвхөн өөрчилсөн бол хадгална: хэн нэгэн яг одоо худалдан авсан бол дарж бичихгүй.`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="text-muted-foreground text-left text-xs">
              <tr>
                {["SKU", "Өнгө", "Хэмжээ", "Үнэ ₮", "Хуучин үнэ ₮", "Нөөц", "Бага нөөц", ""].map((h) => (
                  <th key={h} className="pr-2 pb-2 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} data-testid="variant-row">
                  <td className="pr-2 pb-2">
                    <Input aria-label={`Хувилбар ${i + 1}: SKU`} value={r.sku} maxLength={40} onChange={(e) => update(i, { sku: e.target.value })} />
                  </td>
                  <td className="pr-2 pb-2">
                    <select aria-label={`Хувилбар ${i + 1}: өнгө`} className={field} value={r.color} onChange={(e) => update(i, { color: e.target.value })}>
                      <option value="">—</option>
                      {colors.filter((c) => c.name).map((c) => (
                        <option key={c.name}>{c.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="pr-2 pb-2">
                    <Input aria-label={`Хувилбар ${i + 1}: хэмжээ`} className="w-20" value={r.size} maxLength={20} onChange={(e) => update(i, { size: e.target.value })} />
                  </td>
                  <td className="pr-2 pb-2">
                    <Input aria-label={`Хувилбар ${i + 1}: үнэ`} inputMode="numeric" className="w-28" value={r.price} onChange={(e) => update(i, { price: e.target.value.replace(/\D/g, "") })} />
                  </td>
                  <td className="pr-2 pb-2">
                    <Input aria-label={`Хувилбар ${i + 1}: хуучин үнэ`} inputMode="numeric" className="w-28" value={r.compareAt} onChange={(e) => update(i, { compareAt: e.target.value.replace(/\D/g, "") })} />
                  </td>
                  <td className="pr-2 pb-2">
                    <Input aria-label={`Хувилбар ${i + 1}: нөөц`} inputMode="numeric" className="w-20" value={r.stock} onChange={(e) => update(i, { stock: e.target.value.replace(/\D/g, "") })} />
                  </td>
                  <td className="pr-2 pb-2">
                    <Input aria-label={`Хувилбар ${i + 1}: бага нөөцийн хязгаар`} inputMode="numeric" className="w-20" value={r.threshold} onChange={(e) => update(i, { threshold: e.target.value.replace(/\D/g, "") })} />
                  </td>
                  <td className="pb-2">
                    <Button type="button" variant="ghost" size="icon" aria-label={`Хувилбар ${i + 1}-ийг хасах`} onClick={() => setRows((all) => all.filter((_, j) => j !== i))}>
                      <Trash2Icon />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="text-muted-foreground text-sm">Хувилбар нэмээгүй байна.</p>}
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setRows((all) => [...all, { key: key(), sku: "", color: "", size: "", price: "", compareAt: "", stock: "0", expectedStock: null, threshold: "5" }])}>
          <PlusIcon /> Хувилбар нэмэх
        </Button>
      </Section>

      <Section title="Үзүүлэлт" hint="Барааны хуудасны «Specifications» хэсэг.">
        {specs.map(([label, value], i) => (
          <div key={i} className="flex gap-2">
            <Input aria-label={`Үзүүлэлт ${i + 1}: нэр`} className="w-40" value={label} maxLength={60} onChange={(e) => setSpecs((all) => all.map((s, j): [string, string] => (j === i ? [e.target.value, s[1]] : s)))} />
            <Input aria-label={`Үзүүлэлт ${i + 1}: утга`} value={value} maxLength={300} onChange={(e) => setSpecs((all) => all.map((s, j): [string, string] => (j === i ? [s[0], e.target.value] : s)))} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Үзүүлэлт ${i + 1}-ийг хасах`} onClick={() => setSpecs((all) => all.filter((_, j) => j !== i))}>
              <Trash2Icon />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={specs.length >= 20} onClick={() => setSpecs((all) => [...all, ["", ""]])}>
          <PlusIcon /> Үзүүлэлт нэмэх
        </Button>
      </Section>

      <Section title="SEO" hint="Хоосон бол барааны нэр, тайлбарыг ашиглана.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-seo-title">SEO гарчиг ({seoTitle.length}/70)</Label>
            <Input id="p-seo-title" value={seoTitle} maxLength={70} onChange={(e) => setSeoTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-seo-desc">SEO тайлбар ({seoDescription.length}/160)</Label>
            <Textarea id="p-seo-desc" rows={2} value={seoDescription} maxLength={160} onChange={(e) => setSeoDescription(e.target.value)} />
          </div>
        </div>
        <div className="rounded-xl border p-4" aria-label="Хайлтын үр дүнгийн урьдчилсан харагдац">
          <p className="truncate text-lg text-blue-700 dark:text-blue-400">{seoTitle || name || "Барааны нэр"}</p>
          <p className="text-muted-foreground truncate text-xs">/products/{slug || "…"}</p>
          <p className="mt-1 line-clamp-2 text-sm">{seoDescription || description || "Тайлбар"}</p>
        </div>
      </Section>

      <div className="bg-background/90 fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Badge variant={status === "active" ? "default" : "secondary"}>{STATUS_LABEL[status]}</Badge>
          <span className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")} role={error ? "alert" : "status"}>
            {error ?? (dirty ? "Хадгалаагүй өөрчлөлттэй" : initial.id === undefined ? "Шинэ бараа" : fromPrice ? `Хадгалсан · ${formatMnt(fromPrice)}-аас` : "Хадгалсан")}
          </span>
          <span className="ml-auto flex gap-2">
            {initial.id !== undefined && (
              <Button type="button" variant="outline" className="rounded-full" disabled={pending || dirty} title={dirty ? "Эхлээд өөрчлөлтөө хадгална уу" : undefined} onClick={archive}>
                {status === "archived" ? "Архиваас гаргах" : "Архивлах"}
              </Button>
            )}
            {status !== "active" && (
              <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => save("active")}>
                Хадгалаад нийтлэх
              </Button>
            )}
            <Button type="submit" className="rounded-full" disabled={pending || !dirty}>
              Хадгалах
            </Button>
          </span>
        </div>
      </div>
    </form>
  );
}
