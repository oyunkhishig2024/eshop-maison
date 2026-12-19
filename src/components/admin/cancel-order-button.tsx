"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cancelPendingOrderAction } from "@/server/admin-actions";

export function CancelOrderButton({ orderId }: { orderId: number }) {
  const [pending, start] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="outline" className="rounded-full" disabled={pending} />}>Захиалгыг цуцлах</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Төлөгдөөгүй захиалгыг цуцлах уу?</AlertDialogTitle>
          <AlertDialogDescription>Нөөцийг чөлөөлж, нээлттэй нэхэмжлэхийг хаана. Хэрэв хэрэглэгч яг одоо төлсөн бол цуцлахгүй, төлбөрийг баталгаажуулна.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Болих</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              start(async () => {
                const result = await cancelPendingOrderAction({ orderId });
                if (result.ok) toast.success("Захиалгыг цуцаллаа.");
                else toast.error(result.error);
              })
            }
          >
            Цуцлах
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
