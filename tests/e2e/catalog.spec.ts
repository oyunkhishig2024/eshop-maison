// Seed өгөгдөлтэй DB дээр ажиллана (npm run db:seed). Зөвхөн уншина.
import { expect, test, type Page } from "@playwright/test";
import { testId, text } from "./helpers";

// Cache Components өмнөх хуудсыг нуугаад DOM-д үлдээдэг тул зөвхөн харагдаж буйг тоолно.
const cards = (page: Page) => page.locator("main article").filter({ visible: true });
const filters = (page: Page) => page.getByRole("form", { name: "Шүүлтүүр" });
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
};

test("нүүрээс ангилал, бараа руу орно", async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("амьдралд зориулсан эдлэл");
  await page.getByRole("link", { name: /^Керамик/ }).first().click();
  await expect(page).toHaveURL(/\/categories\/ceramics$/);
  await expect(cards(page)).toHaveCount(3);
  await cards(page).getByRole("link", { name: "Элсэн манхан керамик ваар" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Элсэн манхан керамик ваар" })).toBeVisible();
  await expect(testId(page, "price")).toHaveText("240,000₮");
  expect(errors).toEqual([]);
});

test("filter URL-ээс сэргэж, өөрчлөлт URL-д бичигдэнэ", async ({ page }) => {
  await page.goto("/products?category=ceramics&sort=price-asc");
  await expect(filters(page).getByRole("checkbox", { name: /Керамик/ })).toBeChecked();
  await expect(page.getByRole("combobox", { name: "Эрэмбэлэх" })).toHaveValue("price-asc");
  await expect(cards(page)).toHaveCount(3);
  await expect(cards(page).first()).toContainText("145,000₮");

  await filters(page).getByRole("radio", { name: "250,000₮ хүртэл" }).check();
  await expect(page).toHaveURL(/price=0-250000/);
  await expect(page).toHaveURL(/category=ceramics/);
  await expect(page).toHaveURL(/sort=price-asc/);
  await expect(cards(page)).toHaveCount(2);

  await page.reload();
  await expect(filters(page).getByRole("radio", { name: "250,000₮ хүртэл" })).toBeChecked();
  await expect(cards(page)).toHaveCount(2);

  // Chip хасахад form мөн шинэчлэгдэнэ.
  await page.getByRole("link", { name: "Шүүлтүүр хасах: Керамик" }).click();
  await expect(page).not.toHaveURL(/category=/);
  await expect(filters(page).getByRole("checkbox", { name: /Керамик/ })).not.toBeChecked();

  await page.getByRole("link", { name: "Бүгдийг арилгах" }).click();
  await expect(page).not.toHaveURL(/price=/);
  await expect(filters(page).getByRole("radio", { name: "Бүх үнэ", exact: true })).toBeChecked();
  await expect(cards(page)).toHaveCount(9);
  await page.getByRole("link", { name: "2-р хуудас" }).click();
  await expect(cards(page)).toHaveCount(3);
});

test("кирилл хайлт, бичгийн алдаа, шууд санал", async ({ page }) => {
  await page.goto("/products?q=" + encodeURIComponent("травертн"));
  await expect(cards(page)).toContainText(["Травертин суурьтай бөмбөгөр гэрэл"]);

  await page.goto("/products?q=zzzzzz");
  await expect(text(page, "Тохирох бараа алга")).toBeVisible();

  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Бараа хайх" });
  await search.fill("цамц");
  await expect(page.getByRole("option", { name: /Меринос ноосон цамц/ })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/products\?q=/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("цамц");
  await expect(cards(page).getByRole("link", { name: "Меринос ноосон цамц" })).toBeVisible();
});

test("барааны хуудас: өнгө, размер; байхгүй бараа", async ({ page }) => {
  await page.goto("/products/merino-crew-sweater");
  await page.getByRole("button", { name: "Нүүрсэн саарал" }).click();
  await expect(page.getByRole("button", { name: "Нүүрсэн саарал" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "XL, дууссан" })).toBeDisabled();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await expect(testId(page, "price")).toHaveText("345,000₮");

  await page.goto("/products/baihgui-baraa");
  await expect(page.getByRole("heading", { name: "Хуудас олдсонгүй" })).toBeVisible();
});

test("утсан дээр: шүүлтүүр, цэс, хөндлөн гүйлгэхгүй", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 780 });
  for (const path of ["/", "/products", "/categories/knitwear", "/products/merino-crew-sweater"]) {
    await page.goto(path);
    await expect(page.locator("main").getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
  }
  await page.goto("/products");
  await page.getByRole("button", { name: "Шүүх" }).click();
  await filters(page).getByRole("checkbox", { name: "Зөвхөн бэлэн байгаа" }).check();
  await expect(page).toHaveURL(/inStock=1/);
  await page.getByRole("button", { name: /бараа харах$/ }).click();
  await page.getByRole("button", { name: "Цэс нээх" }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Гэрэлтүүлэг" })).toBeVisible();
});
