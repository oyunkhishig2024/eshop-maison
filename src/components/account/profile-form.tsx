"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfileAction } from "@/server/account-actions";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const changed = value.trim() !== name;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        start(async () => {
          const result = await updateProfileAction({ name: value });
          if (result.ok) toast.success("Нэрийг хадгаллаа.");
          else setError(result.error);
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="profile-name">Нэр</Label>
        <Input id="profile-name" value={value} maxLength={80} autoComplete="name" onChange={(e) => setValue(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="profile-email">Имэйл</Label>
        <Input id="profile-email" value={email} readOnly aria-describedby="profile-email-hint" />
        <p id="profile-email-hint" className="text-muted-foreground text-xs">
          Имэйлийг өөрчлөх боломжгүй.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <Button type="submit" className="rounded-full" disabled={pending || !changed}>
        Хадгалах
      </Button>
    </form>
  );
}
