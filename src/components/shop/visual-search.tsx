"use client";

import { ImageUpIcon, ScanSearchIcon } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ProductCard } from "./product-card";
import { useCatalog } from "./store";

// ЖИШЭЭ КОНТЕНТ: зургийг бодитоор шинжлэхгүй. Сонгосон зургаас тогтмол үр дүн гаргана (репогийн mock-той адил).
// Оруулсан зураг зөвхөн энэ browser-т харагдана, хаана ч илгээгдэхгүй.

const SAMPLES = [
  { slug: "pleated-linen-table-lamp", label: "Ширээний гэрэл", src: "/images/l-pleated-linen-table-lamp.jpg" },
  { slug: "merino-crew-sweater", label: "Ноосон цамц", src: "/images/l-merino-crew-sweater.jpg" },
  { slug: "speckled-mug-set", label: "Керамик аяга", src: "/images/l-speckled-mug-set.jpg" },
];

const FEATURES: Record<string, string[]> = {
  lighting: ["Зөөлөн, дулаан гэрэл", "Даавуун сүүдэрвч", "Ширээний хэмжээ"],
  ceramics: ["Гар хийцийн паалан", "Байгалийн өнгө", "Өдөр тутмын хэрэглээ"],
  knitwear: ["Ноосон нэхмэл", "Дулаан давхарга", "Сонгодог хэв"],
  textiles: ["Зөөлөн нэхмэл", "Байгалийн утас", "Дулаан өнгө"],
  living: ["Байгалийн материал", "Дугуйвтар хэлбэр", "Зочны өрөөнд"],
  accessories: ["Арьс, ноосон эдлэл", "Өдөр бүрийн хэрэглээ", "Мөнгөлөг болон дулаан өнгө"],
};
const GENERIC_FEATURES = ["Байгалийн материал", "Дулаан өнгө", "Минимал хэв"];
const MATCHES = [96, 91, 87];
const MAX_BYTES = 5 * 1024 * 1024;

type Picked = { src: string; label: string; seed: string; slug?: string; objectUrl?: boolean };

function hash(text: string) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

export function VisualSearch() {
  const { products } = useCatalog();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [scanning, setScanning] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);
  // Түр URL-ийг сулла.
  useEffect(() => {
    const url = picked?.objectUrl ? picked.src : null;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [picked]);

  function start(next: Picked) {
    clearTimeout(timer.current);
    setError(null);
    setDone(false);
    setPicked(next);
    setScanning(true);
    timer.current = setTimeout(() => {
      setScanning(false);
      setDone(true);
    }, 1800);
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Зөвхөн зураг (JPG, PNG, WebP) оруулна уу.");
    if (file.size > MAX_BYTES) return setError("Зураг 5MB-аас хэтрэхгүй байх ёстой.");
    start({ src: URL.createObjectURL(file), label: file.name, seed: `${file.name}:${file.size}`, objectUrl: true });
  }

  // Үр дүн: сонгосон жишээний бараа эхэнд, үлдсэнийг ижил ангиллаас, оруулсан зурагт тогтмол сонголт.
  const results = (() => {
    if (!picked || !products.length) return [];
    const base = picked.slug ? products.findIndex((p) => p.slug === picked.slug) : hash(picked.seed) % products.length;
    const first = products[Math.max(base, 0)];
    const same = products.filter((p) => p.slug !== first.slug && p.category === first.category);
    const rest = products.filter((p) => p.slug !== first.slug && p.category !== first.category);
    return [first, ...same, ...rest].filter((p) => p.stock > 0 || p.slug === first.slug).slice(0, 3);
  })();
  const features = (results[0] && FEATURES[results[0].category]) ?? GENERIC_FEATURES;

  return (
    <div>
      <p className="text-muted-foreground text-xs tracking-wider uppercase">Жишээ контент</p>
      <h1 className="font-heading mt-2 text-4xl font-medium tracking-tight">Зургаар хайх</h1>
      <p className="text-muted-foreground mt-3 max-w-xl text-pretty">
        Зураг оруулж эсвэл жишээ сонгоод төстэй бараа харна уу. Энэ нь жишээ харагдац: зургийг бодитоор шинжлэхгүй, оруулсан зураг хаашаа ч илгээгдэхгүй.
      </p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-5">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              onFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "bg-card focus-within:ring-ring/50 relative grid aspect-4/5 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed text-center transition-colors focus-within:ring-3",
              dragging && "border-foreground bg-muted",
            )}
          >
            <input type="file" accept="image/*" className="sr-only" aria-label="Зураг оруулах" onChange={(e) => onFile(e.target.files?.[0])} />
            {picked ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- түр blob URL, next/image-д тохирохгүй */}
                <img src={picked.src} alt={picked.label} className="absolute inset-0 size-full object-cover" />
                {scanning && (
                  <>
                    <span className="bg-caramel/20 absolute inset-0" />
                    <span className="bg-caramel absolute inset-x-0 h-0.5 shadow-[0_0_18px_4px] shadow-caramel/60 top-0 motion-safe:animate-[scan_1.8s_ease-in-out_infinite]" />
                  </>
                )}
              </>
            ) : (
              <span className="text-muted-foreground flex flex-col items-center gap-3 p-6 text-sm">
                <ImageUpIcon className="size-8" />
                Зургаа энд чирж оруулах эсвэл дарж сонгох
              </span>
            )}
          </label>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}

          <div>
            <p className="text-muted-foreground mb-2 text-xs tracking-wider uppercase">Эсвэл жишээ сонгох</p>
            <div className="grid grid-cols-3 gap-3">
              {SAMPLES.map((s) => (
                <button
                  key={s.slug}
                  type="button"
                  onClick={() => start({ src: s.src, label: s.label, seed: s.slug, slug: s.slug })}
                  aria-label={`Жишээ: ${s.label}`}
                  className={cn("relative aspect-square overflow-hidden rounded-xl border outline-none focus-visible:ring-3", picked?.slug === s.slug && "ring-foreground ring-2")}
                >
                  <Image src={s.src} alt="" fill sizes="120px" className="object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div aria-live="polite">
          {!picked && (
            <div className="text-muted-foreground flex h-full min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-10 text-center text-sm">
              <ScanSearchIcon className="size-8" />
              Зураг сонгохоор үр дүн энд гарна.
            </div>
          )}
          {scanning && <p className="text-muted-foreground text-sm">Зургийг шинжилж байна…</p>}
          {done && (
            <div className="space-y-8">
              <div>
                <h2 className="font-heading text-2xl">Илэрсэн шинж</h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {features.map((f) => (
                    <li key={f} className="bg-secondary rounded-full px-3.5 py-1.5 text-sm">
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="font-heading text-2xl">Төстэй бараа</h2>
                <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3">
                  {results.map((p, i) => (
                    <div key={p.slug}>
                      <ProductCard product={p} sizes="(min-width: 1024px) 20vw, 50vw" />
                      <p className="text-caramel mt-2 text-xs font-medium">{MATCHES[i]}% төстэй</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
