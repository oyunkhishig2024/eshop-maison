"use client";

import { createAuthClient } from "@neon/auth/next";

// Ижил origin дээрх /api/auth proxy-той харьцана.
export const authClient = createAuthClient();

export async function signOut() {
  await authClient.signOut();
  // Бүтэн ачаалал зориуд: client router-ын кэшлэсэн нэвтэрсэн хуудсуудыг хаяна.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.assign("/");
}
