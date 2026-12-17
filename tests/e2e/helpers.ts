import type { Locator, Page } from "@playwright/test";

export const PASSWORD = `Pw-${Date.now()}-test`;

/** Жинхэнэ Neon Auth дээр түр хэрэглэгч бүртгэнэ; тест нь дараа нь устгах ёстой. */
export async function signUp(page: Page, email: string, next: string) {
  await page.goto(`/auth/sign-up?next=${encodeURIComponent(next)}`);
  await field(page, "Нэр").fill("Тест Хэрэглэгч");
  await field(page, "Имэйл").fill(email);
  await field(page, "Нууц үг").fill(PASSWORD);
  await page.getByRole("button", { name: "Бүртгүүлэх", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/"));
}

export async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/auth/sign-in?next=${encodeURIComponent(next)}`);
  await field(page, "Имэйл").fill(email);
  await field(page, "Нууц үг").fill(PASSWORD);
  await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/"));
}

/** Server action-ий хариу бүрэн ирэхийг хүлээнэ: optimistic UI түүнээс өмнө шинэчлэгдчихдэг. */
export async function saved(page: Page, action: () => Promise<unknown>) {
  const response = page.waitForResponse((r) => r.request().method() === "POST" && "next-action" in r.request().headers());
  await action();
  await (await response).finished();
}

// Ачаалж байх үед React ижил агуулгыг нуугдмал <div hidden id="S:…">-д түр давхар барьдаг тул
// locator хоёр элементтэй таараад тест санамсаргүй унана. Role locator нуугдмалыг үл тоомсорлодог,
// харин text, label, test id-г эдгээрээр хайна. «Байхгүй» гэсэн шалгалтад (toHaveCount(0)) бүү ашигла:
// тэр нь нуугдмал хэсгийг ч шалгах ёстой.
type Scope = Page | Locator;
export const text = (scope: Scope, value: string | RegExp, options?: { exact?: boolean }) => scope.getByText(value, options).filter({ visible: true });
export const field = (scope: Scope, label: string) => scope.getByLabel(label).filter({ visible: true });
export const testId = (scope: Scope, id: string) => scope.getByTestId(id).filter({ visible: true });
