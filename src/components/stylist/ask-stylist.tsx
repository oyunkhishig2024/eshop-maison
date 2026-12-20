"use client";

import { SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStylist } from "./stylist-provider";

/** Чатыг нээж, оролтод асуулт бэлдэнэ. Stylist идэвхгүй орчинд харагдахгүй. */
export function AskStylistButton({ prompt, children, className, variant = "outline" }: { prompt?: string; children: React.ReactNode; className?: string; variant?: "outline" | "default" }) {
  const { enabled, ask } = useStylist();
  if (!enabled) return null;
  return (
    <Button variant={variant} onClick={() => ask(prompt)} className={cn("rounded-full", className)}>
      <SparklesIcon data-icon="inline-start" className="text-caramel" /> {children}
    </Button>
  );
}
