// Зургаар хайх: жишээ контент (SHOW_MOCK_AI=true, e2e тохиргоонд). Зураг хаашаа ч илгээгдэхгүй.
import { expect, test } from "@playwright/test";
import { text } from "./helpers";

test("жишээ зураг сонгоход шинжилгээ, илэрсэн шинж, төстэй бараа гарна", async ({ page }) => {
  await page.goto("/visual-search");
  await expect(page.getByRole("heading", { name: "Зургаар хайх", level: 1 })).toBeVisible();
  await expect(text(page, "Жишээ контент").first()).toBeVisible();

  await page.getByRole("button", { name: "Жишээ: Керамик аяга" }).click();
  await expect(text(page, "Зургийг шинжилж байна…")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Илэрсэн шинж" })).toBeVisible();
  const cards = page.locator("main article");
  await expect(cards).toHaveCount(3);
  await expect(cards.first().getByRole("link")).toHaveAttribute("href", "/products/speckled-mug-set");
  await expect(text(page, "96% төстэй")).toBeVisible();
});

test("зураг биш файлыг татгалзаж, зургийг зөвхөн дотор нь харуулна", async ({ page }) => {
  await page.goto("/visual-search");
  const requests: string[] = [];
  page.on("request", (r) => r.method() === "POST" && requests.push(r.url()));

  await page.getByLabel("Зураг оруулах").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.locator("main").getByRole("alert")).toContainText("Зөвхөн зураг");

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel("Зураг оруулах").setInputFiles({ name: "room.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("heading", { name: "Төстэй бараа" })).toBeVisible();
  await expect(page.getByAltText("room.png")).toBeVisible();
  expect(requests).toEqual([]);
});

test("хайлтын самбараас «Зургаар хайх», «Stylist-аас асуух» руу орно", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("combobox", { name: "Бараа хайх" }).click();
  await page.getByRole("option", { name: "Зургаар хайх" }).click();
  await expect(page).toHaveURL(/\/visual-search$/);

  await page.getByRole("combobox", { name: "Бараа хайх" }).click();
  await page.getByRole("option", { name: "Stylist-аас асуух" }).click();
  await expect(page.getByRole("dialog", { name: "Stylist чат" })).toBeVisible();
});
