"use client";

import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/client";

export function SignOutButton() {
  return (
    <Button variant="outline" className="rounded-full" onClick={() => signOut()}>
      Гарах
    </Button>
  );
}
