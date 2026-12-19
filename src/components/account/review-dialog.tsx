"use client";

import { StarIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { submitReviewAction } from "@/server/review-actions";

export function ReviewDialog({ productId, productName, existing }: { productId: number; productName: string; existing?: { rating: number; title: string; body: string } }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className="rounded-full" />}>{existing ? "Сэтгэгдлээ засах" : "Сэтгэгдэл бичих"}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{productName}</DialogTitle>
          <DialogDescription>Сэтгэгдэл таны нэрийн эхний хэсэг, овгийн эхний үсгээр (жиш. «Бат Б.») шууд нийтлэгдэнэ. Дараа нь засаж болно.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const result = await submitReviewAction({ productId, rating, title, body });
              if (!result.ok) return setError(result.error);
              toast.success("Сэтгэгдлийг нийтэллээ.");
              setOpen(false);
            });
          }}
        >
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Үнэлгээ</legend>
            <div className="flex gap-1" role="radiogroup" aria-label="Үнэлгээ">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="cursor-pointer">
                  <input type="radio" name={`rating-${productId}`} value={n} checked={rating === n} onChange={() => setRating(n)} className="peer sr-only" aria-label={`${n} од`} />
                  <StarIcon className={cn("peer-focus-visible:ring-ring size-7 rounded transition-colors peer-focus-visible:ring-2", n <= rating ? "fill-caramel text-caramel" : "text-muted-foreground")} />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor={`review-title-${productId}`}>Гарчиг</Label>
            <Input id={`review-title-${productId}`} value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`review-body-${productId}`}>Сэтгэгдэл</Label>
            <Textarea id={`review-body-${productId}`} rows={5} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" className="rounded-full" disabled={pending}>
              {existing ? "Хадгалах" : "Нийтлэх"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
