"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { retryReceiptAction } from "@/server/admin-actions";

export function ReceiptButton({ orderId, label }: { orderId: number; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      className="rounded-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await retryReceiptAction({ orderId });
          if (result.ok) toast.success(result.message ?? "Дууслаа.");
          else toast.error(result.error);
        })
      }
    >
      {label}
    </Button>
  );
}
