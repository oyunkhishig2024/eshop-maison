"use client";

import dynamic from "next/dynamic";
import { createContext, use, useState } from "react";
import { StylistLauncher } from "./stylist-launcher";

// Чатын нээлттэй/хаалттай төлөв, бэлдсэн асуулт. Дэлгүүрийн бүх хуудсанд нэг удаа (ShopChrome).
// Самбарыг анх нээхэд л татна: нээгээгүй хэрэглэгчид чатын код ачаалагдахгүй.
const Panel = dynamic(() => import("./stylist-panel").then((m) => m.StylistPanel), { ssr: false });

type Ctx = {
  enabled: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Самбарыг нээж, оролтын талбарт бэлдсэн асуулт тавина (автоматаар илгээхгүй: эрх зарцуулдаг). */
  ask: (text?: string) => void;
  draft: { text: string; nonce: number } | null;
};

const StylistContext = createContext<Ctx>({ enabled: false, open: false, setOpen: () => {}, ask: () => {}, draft: null });

export function StylistProvider({ mode, children }: { mode: "live" | "mock" | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const [draft, setDraft] = useState<Ctx["draft"]>(null);
  const show = (next: boolean) => {
    setOpen(next);
    if (next) setEverOpened(true);
  };
  const ctx: Ctx = {
    enabled: mode !== null,
    open,
    setOpen: show,
    ask(text) {
      if (text) setDraft({ text, nonce: Date.now() });
      show(true);
    },
    draft,
  };
  return (
    <StylistContext value={ctx}>
      {children}
      {mode && <StylistLauncher />}
      {mode && everOpened && <Panel mode={mode} />}
    </StylistContext>
  );
}

export const useStylist = () => use(StylistContext);
