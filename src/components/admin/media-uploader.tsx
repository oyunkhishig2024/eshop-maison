"use client";

import { upload } from "@imagekit/next";
import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_IMAGES, MAX_VIDEO_BYTES, VIDEO_TYPES } from "@/lib/product-input";

export type MediaItem = { key: string; type: "image" | "video"; url: string; alt: string };

type Auth = { token: string; signature: string; expire: number; publicKey: string };
const mb = (bytes: number) => `${Math.round(bytes / 1024 / 1024)}MB`;

/** Browser → ImageKit шууд байршуулна. Гарын үсгийг зөвхөн админд /api/imagekit/auth өгнө; private key client-д хүрэхгүй. */
async function sign(): Promise<Auth> {
  const response = await fetch("/api/imagekit/auth", { cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 503 ? "ImageKit тохируулаагүй байна." : "Байршуулах эрх авч чадсангүй.");
  return response.json();
}

type Job = { id: string; name: string; progress: number; error?: string };

export function MediaUploader({ media, onChange }: { media: MediaItem[]; onChange: (update: (prev: MediaItem[]) => MediaItem[]) => void }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const images = media.filter((m) => m.type === "image");
  const video = media.find((m) => m.type === "video");

  const patch = (id: string, change: Partial<Job> | null) => setJobs((all) => (change ? all.map((j) => (j.id === id ? { ...j, ...change } : j)) : all.filter((j) => j.id !== id)));

  async function send(file: File, type: "image" | "video") {
    const id = crypto.randomUUID();
    setJobs((all) => [...all, { id, name: file.name, progress: 0 }]);
    try {
      const auth = await sign();
      const result = await upload({
        file,
        fileName: file.name,
        folder: "/maison/products",
        useUniqueFileName: true,
        ...auth,
        onProgress: (e) => patch(id, { progress: Math.round((e.loaded / e.total) * 100) }),
      });
      if (!result.url) throw new Error("ImageKit хариу өгсөнгүй.");
      const item: MediaItem = { key: id, type, url: result.url, alt: "" };
      // Видеог нэг л байлгана: шинийг оруулбал хуучныг солино.
      onChange((prev) => (type === "video" ? [...prev.filter((m) => m.type !== "video"), item] : [...prev, item]));
      patch(id, null);
    } catch (e) {
      patch(id, { error: e instanceof Error ? e.message : "Байршуулж чадсангүй." });
    }
  }

  function pick(files: FileList | null, type: "image" | "video") {
    if (!files) return;
    const allowed: readonly string[] = type === "image" ? IMAGE_TYPES : VIDEO_TYPES;
    const limit = type === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    let room = type === "image" ? MAX_IMAGES - images.length : 1;
    for (const file of files) {
      if (!allowed.includes(file.type)) toast.error(`«${file.name}»: ${type === "image" ? "JPG, PNG, WebP, AVIF" : "MP4, WebM, MOV"} форматтай байх ёстой.`);
      else if (file.size > limit) toast.error(`«${file.name}» ${mb(limit)}-аас том байна.`);
      else if (room <= 0) toast.error(type === "image" ? `Зураг хамгийн ихдээ ${MAX_IMAGES}.` : "Видео нэг л байна.");
      else {
        room--;
        void send(file, type);
      }
    }
  }

  const move = (url: string, delta: -1 | 1) =>
    onChange((prev) => {
      const imgs = prev.filter((m) => m.type === "image");
      const from = imgs.findIndex((m) => m.url === url);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= imgs.length) return prev;
      [imgs[from], imgs[to]] = [imgs[to], imgs[from]];
      return [...imgs, ...prev.filter((m) => m.type === "video")];
    });
  const remove = (url: string) => onChange((prev) => prev.filter((m) => m.url !== url));
  const setAlt = (url: string, alt: string) => onChange((prev) => prev.map((m) => (m.url === url ? { ...m, alt } : m)));

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Зураг ({images.length}/{MAX_IMAGES}) <span className="text-muted-foreground font-normal">· эхнийх нь нүүр зураг · ≤{mb(MAX_IMAGE_BYTES)}</span>
          </p>
          <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={images.length >= MAX_IMAGES} nativeButton={false} render={<label htmlFor="image-input" />}>
            Зураг нэмэх
          </Button>
          <input id="image-input" type="file" accept={IMAGE_TYPES.join(",")} multiple className="sr-only" onChange={(e) => { pick(e.target.files, "image"); e.target.value = ""; }} />
        </div>
        {images.length === 0 ? (
          <p className="text-muted-foreground mt-3 rounded-xl border border-dashed p-6 text-center text-sm">Зураг оруулаагүй байна.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {images.map((m, i) => (
              <li key={m.url} className="flex gap-3 rounded-xl border p-3" data-testid="media-image">
                <span className="bg-muted relative size-20 shrink-0 overflow-hidden rounded-lg">
                  <Image src={m.url} alt="" fill sizes="80px" unoptimized className="object-cover" />
                </span>
                <span className="min-w-0 flex-1 space-y-2">
                  <Input aria-label={`Зураг ${i + 1}: тайлбар (alt)`} placeholder="Зургийн тайлбар (alt)" value={m.alt} maxLength={200} onChange={(e) => setAlt(m.url, e.target.value)} />
                  <span className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Зураг ${i + 1}-ийг урагш`} disabled={i === 0} onClick={() => move(m.url, -1)}>
                      <ArrowUpIcon />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Зураг ${i + 1}-ийг хойш`} disabled={i === images.length - 1} onClick={() => move(m.url, 1)}>
                      <ArrowDownIcon />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Зураг ${i + 1}-ийг хасах`} onClick={() => remove(m.url)}>
                      <Trash2Icon />
                    </Button>
                    {i === 0 && <span className="text-muted-foreground ml-2 text-xs">Нүүр зураг</span>}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Видео <span className="text-muted-foreground font-normal">· нэг ширхэг · ≤{mb(MAX_VIDEO_BYTES)}</span>
          </p>
          <Button type="button" variant="outline" size="sm" className="rounded-full" nativeButton={false} render={<label htmlFor="video-input" />}>
            {video ? "Видео солих" : "Видео нэмэх"}
          </Button>
          <input id="video-input" type="file" accept={VIDEO_TYPES.join(",")} className="sr-only" onChange={(e) => { pick(e.target.files, "video"); e.target.value = ""; }} />
        </div>
        {video && (
          <div className="mt-3 flex items-start gap-3 rounded-xl border p-3" data-testid="media-video">
            <video src={video.url} className="bg-muted h-24 w-40 rounded-lg object-cover" controls preload="metadata" muted />
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Видеог хасах" onClick={() => remove(video.url)}>
              <Trash2Icon />
            </Button>
          </div>
        )}
      </div>

      {jobs.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.id} className="text-sm">
              <span className="flex justify-between gap-2">
                <span className="truncate">{j.name}</span>
                {j.error ? (
                  <button type="button" className="text-destructive underline" onClick={() => patch(j.id, null)}>
                    {j.error} · хаах
                  </button>
                ) : (
                  <span className="text-muted-foreground tabular-nums">{j.progress}%</span>
                )}
              </span>
              {!j.error && <span className="bg-muted mt-1 block h-1 overflow-hidden rounded-full"><span className="bg-foreground block h-full transition-all" style={{ width: `${j.progress}%` }} /></span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
