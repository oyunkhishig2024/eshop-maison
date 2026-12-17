import type { Page } from "@playwright/test";

export const PASSWORD = `Pw-${Date.now()}-test`;

/** Жинхэнэ Neon Auth дээр түр хэрэглэгч бүртгэнэ; тест нь дараа нь устгах ёстой. */
export async function signUp(page: Page, email: string, next: string) {
  await page.goto(`/auth/sign-up?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Нэр").fill("Тест Хэрэглэгч");
  await page.getByLabel("Имэйл").fill(email);
  await page.getByLabel("Нууц үг").fill(PASSWORD);
  await page.getByRole("button", { name: "Бүртгүүлэх", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/"));
}

export async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/auth/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Имэйл").fill(email);
  await page.getByLabel("Нууц үг").fill(PASSWORD);
  await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/"));
}

/** Server action-ий хариу бүрэн ирэхийг хүлээнэ: optimistic UI түүнээс өмнө шинэчлэгдчихдэг. */
export async function saved(page: Page, action: () => Promise<unknown>) {
  const response = page.waitForResponse((r) => r.request().method() === "POST" && "next-action" in r.request().headers());
  await action();
  await (await response).finished();
}
