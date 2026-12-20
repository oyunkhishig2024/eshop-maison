"use client";

import { SparklesIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStylist } from "./stylist-provider";

/** Баруун доод хөвөгч товч. Самбар нээлттэй үед нуугдана (самбар дээрх ✕-ээр хаана). */
export function StylistLauncher() {
  const { open, setOpen } = useStylist();
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Stylist чат нээх"
      aria-haspopup="dialog"
      aria-expanded={open}
      className={cn(
        "bg-primary text-primary-foreground fixed right-4 bottom-4 z-40 flex h-12 items-center gap-2 rounded-full px-5 text-sm font-medium shadow-lg transition-all hover:-translate-y-0.5 sm:right-6 sm:bottom-6",
        open && "pointer-events-none translate-y-2 opacity-0",
      )}
      tabIndex={open ? -1 : 0}
    >
      <SparklesIcon className="text-caramel size-4" />
      Stylist
    </button>
  );
}
