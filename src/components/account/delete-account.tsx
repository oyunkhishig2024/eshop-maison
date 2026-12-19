"use client";

import { useState, useTransition } from "react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth/client";
import { deleteAccountAction } from "@/server/account-actions";

export function DeleteAccount({ email }: { email: string }) {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const matches = confirm.trim().toLowerCase() === email.toLowerCase();

  return (
    <AlertDialog onOpenChange={() => { setConfirm(""); setError(undefined); }}>
      <AlertDialogTrigger render={<Button variant="outline" className="text-destructive rounded-full" />}>Бүртгэл устгах</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Бүртгэлээ устгах уу?</AlertDialogTitle>
          <AlertDialogDescription>
            Энэ үйлдлийг буцаах боломжгүй. Бүртгэл, сагс, хадгалсан бараа, таны бичсэн сэтгэгдэл устна. Өмнөх захиалгууд нягтлангийн бүртгэлд хадгалагдах бөгөөд таны бүртгэлтэй холбогдохоо болино.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="delete-confirm">Баталгаажуулахын тулд имэйл хаягаа бичнэ үү: {email}</Label>
          <Input id="delete-confirm" value={confirm} autoComplete="off" onChange={(e) => setConfirm(e.target.value)} />
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Болих</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={!matches || pending}
            onClick={() =>
              start(async () => {
                setError(undefined);
                const result = await deleteAccountAction({ confirmEmail: confirm });
                if (!result.ok) return setError(result.error);
                // Session мөр устсан. Cookie-г цэвэрлэж, router-ын кэшийг хаяхын тулд бүтэн ачаалал.
                await authClient.signOut().catch(() => {});
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                location.assign("/");
              })
            }
          >
            Бүртгэлийг устгах
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
