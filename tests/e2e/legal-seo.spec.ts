// Legal хуудас, footer холбоос, зөвшөөрлийн мөр, SEO (metadata, JSON-LD, robots, sitemap).
import { expect, test } from "@playwright/test";
import { text } from "./helpers";

const PAGES = [
  ["terms", "Үйлчилгээний нөхцөл"],
  ["privacy", "Нууцлалын бодлого"],
  ["shipping-returns", "Хүргэлт ба буцаалт"],
] as const;

for (const [slug, title] of PAGES) {
  test(`/legal/${slug} нээгдэж, ноорог тэмдэглэлтэй`, async ({ page }) => {
    await page.goto(`/legal/${slug}`);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByRole("note")).toContainText("хуульчаар хянуулаагүй");
    await expect(page).toHaveTitle(new RegExp(title));
  });
}

test("үл мэдэгдэх legal хуудас: 404 статус, noindex (хайлтын роботын харах HTML)", async ({ request, page }) => {
  const res = await request.get("/legal/admin");
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain('<meta name="robots" content="noindex"');
  await page.goto("/legal/admin");
  await expect(page.getByRole("heading", { name: "Хуудас олдсонгүй" })).toBeVisible();
});

test("footer-ийн «Тусламж, нөхцөл» багана legal хуудас руу хөтөлнө", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer").filter({ visible: true });
  await expect(footer.getByText("Тусламж, нөхцөл")).toBeVisible();
  await footer.getByRole("link", { name: "Нууцлалын бодлого" }).click();
  await expect(page).toHaveURL(/\/legal\/privacy$/);
});

test("бүртгэл, захиалгын товчны дэргэд зөвшөөрлийн мөр байна", async ({ page }) => {
  await page.goto("/auth/sign-up");
  await expect(text(page, "«Бүртгүүлэх» товчийг дарснаар")).toBeVisible();
  await expect(page.getByRole("link", { name: "Үйлчилгээний нөхцөл" }).filter({ visible: true }).first()).toHaveAttribute("href", "/legal/terms");

  await page.goto("/auth/sign-in");
  await expect(page.getByText("товчийг дарснаар")).toHaveCount(0);
});

test("бүртгэл устгах заавар UI-тай нийцнэ", async ({ page }) => {
  await page.goto("/legal/privacy");
  await expect(text(page, "«Бүртгэл устгах» хэсгээс өөрөө устгана")).toBeVisible();
});

test("барааны хуудас: гарчиг, Open Graph зураг, JSON-LD", async ({ page }) => {
  await page.goto("/products/speckled-mug-set");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /.+/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/products\/speckled-mug-set$/);
  const raw = await page.locator('script[type="application/ld+json"]').first().textContent();
  const ld = JSON.parse(raw!);
  expect(ld["@type"]).toBe("Product");
  expect(JSON.stringify(ld.offers)).toContain('"priceCurrency":"MNT"');
  expect(raw).not.toContain("<");
});

test("ангиллын хуудас: Open Graph, нүүр: Organization JSON-LD", async ({ page }) => {
  await page.goto("/categories/ceramics");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /.+/);
  await page.goto("/");
  const raw = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(raw!)["@type"]).toBe("Organization");
});

test("сагс, бүртгэл, захиалгын урсгал noindex", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.goto("/auth/sign-in");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test("robots.txt нууц хэсгийг хаана, sitemap-д зөвхөн нийтийн хуудас орно", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  for (const p of ["/admin", "/api/", "/account", "/checkout", "/auth"]) expect(robots).toContain(`Disallow: ${p}`);
  expect(robots).toMatch(/Sitemap: .+\/sitemap\.xml/);

  const res = await request.get("/sitemap.xml");
  expect(res.ok()).toBe(true);
  const xml = await res.text();
  expect(xml).toContain("/products/speckled-mug-set");
  expect(xml).toContain("/categories/ceramics");
  expect(xml).toContain("/legal/privacy");
  expect(xml).not.toMatch(/\/(admin|account|checkout|auth|cart)\b/);
});
