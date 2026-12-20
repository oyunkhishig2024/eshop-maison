"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { resendConfirmationAction, retryEmailAction } from "@/server/admin-actions";

type Props = { orderId: number; retryId?: never; label: string } | { orderId?: never; retryId: number; label: string };

/** Админы и-мэйл товчнууд: үр дүнг (илгээсэн, алгассан, алдаа) бодитоор мэдэгдэнэ. */
export function EmailButton({ orderId, retryId, label }: Props) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      className="rounded-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = orderId !== undefined ? await resendConfirmationAction({ orderId }) : await retryEmailAction({ id: retryId! });
          if (result.ok) toast.success(result.message ?? "Дууслаа.");
          else toast.error(result.error);
        })
      }
    >
      {pending ? "Илгээж байна…" : label}
    </Button>
  );
}
