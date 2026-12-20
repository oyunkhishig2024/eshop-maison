// Утас (390px) болон desktop (1440px) дээр нийтийн хуудсууд хажуугаар гүйдэггүй, консол алдаагүй.
import { expect, test } from "@playwright/test";

const PATHS = ["/", "/products", "/products/speckled-mug-set", "/categories/ceramics", "/cart", "/wishlist", "/compare", "/visual-search", "/auth/sign-in", "/auth/sign-up", "/legal/terms", "/legal/privacy", "/legal/shipping-returns"];
const VIEWPORTS = [
  { name: "утас", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
];

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const path of PATHS) {
      test(`${path}: хажуугийн гүйлт, консол алдаа байхгүй`, async ({ page }) => {
        const problems: string[] = [];
        page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
        page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));

        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expect(page.locator("main h1").first()).toBeVisible();

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, "хуудас хажуугаар гүйж байна").toBeLessThanOrEqual(0);
        expect(problems).toEqual([]);
      });
    }
  });
}
