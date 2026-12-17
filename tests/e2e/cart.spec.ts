// Seed өгөгдөлтэй хөгжүүлэлтийн DB дээр ажиллана. Өөрийн үүсгэсэн хэрэглэгч, сагсаа л устгана.
import { Pool } from "@neondatabase/serverless";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { saved, signIn, signUp } from "./helpers";

const email = `e2e-cart-${Date.now()}@example.com`;
const cartIds = new Set<string>();
let pool: Pool;

test.beforeAll(() => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
});

test.afterAll(async () => {
  await pool.query("delete from carts where id = any($1::uuid[])", [[...cartIds]]);
  await pool.query('delete from neon_auth."user" where email = $1', [email]); // сагс, wishlist cascade
  await pool.end();
});

test.afterEach(async ({ context }) => rememberCart(context));

async function rememberCart(context: BrowserContext) {
  const cookie = (await context.cookies()).find((c) => c.name === "cart_id");
  if (cookie) cartIds.add(cookie.value);
  return cookie;
}

const bag = (page: Page) => page.getByRole("dialog", { name: /^Сагс/ });
const bagButton = (page: Page, count: number) => page.getByRole("button", { name: `Сагс нээх, ${count} бараа` });
const line = (page: Page, name: string) => page.locator("li").filter({ hasText: name }).filter({ has: page.getByTestId("qty"), visible: true });

async function addFromProductPage(page: Page, slug: string) {
  await page.goto(`/products/${slug}`);
  await saved(page, () => page.getByRole("button", { name: "Сагсанд хийх", exact: true }).click());
  await expect(bag(page)).toBeVisible();
}

test("зочин: размер сонгож нэмэх, тоо өөрчлөх, дахин ачаалахад үлдэх", async ({ page }) => {
  await page.goto("/products/merino-crew-sweater");
  await page.getByRole("button", { name: "Сагсанд хийх" }).click();
  await expect(page.getByText("Размераа сонгоно уу")).toBeVisible();
  await expect(bag(page)).toHaveCount(0);

  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Тоо нэмэх" }).click();
  await saved(page, () => page.getByRole("button", { name: "Сагсанд хийх" }).click());
  await expect(bag(page).getByTestId("qty")).toHaveText("2");
  await expect(bag(page)).toContainText("690,000₮");

  await page.goto("/cart");
  await expect(line(page, "Меринос ноосон цамц")).toContainText("Размер M");
  await expect(page.getByTestId("cart-total")).toHaveText("690,000₮"); // босго давсан тул хүргэлт үнэгүй
  await saved(page, () => page.getByRole("button", { name: "Тоо хасах" }).click());
  await expect(page.getByTestId("cart-total")).toHaveText("345,000₮");
  await page.reload();
  await expect(line(page, "Меринос ноосон цамц").getByTestId("qty")).toHaveText("1");

  await page.getByRole("button", { name: "Меринос ноосон цамц хасах" }).click();
  await expect(page.getByText("Таны сагс хоосон байна")).toBeVisible();
  await expect(bagButton(page, 0)).toBeVisible();
});

test("хүргэлтийн төлбөр ба нөөцөөс илүү нэмэхгүй", async ({ page }) => {
  await addFromProductPage(page, "speckled-mug-set");
  await page.goto("/cart");
  await expect(page.getByTestId("cart-total")).toHaveText("151,000₮");

  const { rows } = await pool.query<{ stock: number }>("select stock from product_variants where sku = 'ELT-TAN'");
  const stock = rows[0].stock; // seed нөөцийг бага зэрэг өөрчилдөг тул DB-ээс уншина
  await page.goto("/products/everyday-leather-tote");
  const more = page.getByRole("button", { name: "Тоо нэмэх" });
  for (let i = 1; i < stock; i++) await more.click();
  await expect(more).toBeDisabled();
  await saved(page, () => page.getByRole("button", { name: "Сагсанд хийх" }).click());
  const inBag = bag(page).locator("li").filter({ hasText: "Өдөр тутмын арьсан цүнх" }).getByTestId("qty");
  await expect(inBag).toHaveText(String(stock));
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Сагсанд хийх" }).click();
  await expect(page.getByText(`Нөөцөд ${stock} ширхэг л байна`)).toBeVisible();
  await expect(inBag).toHaveText(String(stock));
});

test("зочны сагс нэвтрэхэд нэгтгэгдэнэ; бусдын cookie-гоор нээгдэхгүй", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();

  await addFromProductPage(page, "speckled-mug-set");
  await rememberCart(context);

  await test.step("бүртгүүлэхэд зочны сагс түүнийх болно", async () => {
    await signUp(page, email, "/cart");
    await expect(line(page, "Цэгэн хээтэй аяга").getByTestId("qty")).toHaveText("1");
    const { rows } = await pool.query<{ id: string }>(`select c.id from carts c join neon_auth."user" u on u.id = c.user_id where u.email = $1`, [email]);
    expect(rows).toHaveLength(1);
    cartIds.add(rows[0].id);
  });

  await test.step("гарсны дараа зочинд харагдахгүй", async () => {
    await page.goto("/account");
    await page.getByRole("button", { name: "Гарах" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await page.goto("/cart");
    await expect(page.getByText("Таны сагс хоосон байна")).toBeVisible();
  });

  await test.step("дахин зочноор нэмээд нэвтрэхэд тоо нэмэгдэнэ", async () => {
    await addFromProductPage(page, "speckled-mug-set");
    await addFromProductPage(page, "cashmere-rib-beanie");
    await rememberCart(context);
    await signIn(page, email, "/cart");
    await expect(line(page, "Цэгэн хээтэй аяга").getByTestId("qty")).toHaveText("2");
    await expect(line(page, "Ноолууран малгай").getByTestId("qty")).toHaveText("1");
    await page.reload();
    await expect(line(page, "Цэгэн хээтэй аяга").getByTestId("qty")).toHaveText("2");
  });

  await test.step("хэрэглэгчийн сагсны id-г cookie-д хийсэн ч бусдад нээгдэхгүй", async () => {
    const { rows } = await pool.query<{ id: string }>(`select c.id from carts c join neon_auth."user" u on u.id = c.user_id where u.email = $1`, [email]);
    const other = await browser.newContext();
    await other.addCookies([{ name: "cart_id", value: rows[0].id, url: "http://localhost:3100" }]);
    const intruder = await other.newPage();
    await intruder.goto("/cart");
    await expect(intruder.getByText("Таны сагс хоосон байна")).toBeVisible();
    await other.close();
  });

  await test.step("wishlist: нэвтэрсэн үед хадгалж, дахин ачаалахад үлдэнэ", async () => {
    await page.goto("/products/dune-stoneware-vase");
    const heart = page.getByRole("button", { name: /^Элсэн манхан керамик ваар: хадгал/ }).first();
    await heart.click();
    await expect(page.getByText("Хадгалсан жагсаалтад нэмлээ")).toBeVisible();
    await page.goto("/wishlist");
    await expect(page.locator("main article").filter({ visible: true })).toContainText(["Элсэн манхан керамик ваар"]);
    await page.getByRole("button", { name: "Элсэн манхан керамик ваар: хадгалснаас хасах" }).click();
    await expect(page.getByText("Хадгалсан бараа алга")).toBeVisible();
  });

  await context.close();
});

test("зочин wishlist дарахад нэвтрэхийг санал болгоно", async ({ page }) => {
  await page.goto("/products/dune-stoneware-vase");
  const heart = page.getByRole("button", { name: "Элсэн манхан керамик ваар: хадгалах" }).first();
  await heart.click();
  await expect(page.getByText("Хадгалахын тулд нэвтэрнэ үү")).toBeVisible();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await page.goto("/wishlist");
  await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fwishlist/);
});

test("харьцуулах: сонгох, хадгалагдах, арилгах", async ({ page }) => {
  await page.goto("/categories/ceramics");
  await page.getByRole("button", { name: "Элсэн манхан керамик ваар: харьцуулах" }).click();
  await page.getByRole("button", { name: "Шавар өнгийн гурван ваар: харьцуулах" }).click();
  const tray = page.getByRole("region", { name: "Харьцуулах бараа" });
  await tray.getByRole("link", { name: "Харьцуулах (2)" }).click();
  await expect(page).toHaveURL(/\/compare$/);
  const table = page.getByRole("table");
  await expect(table).toContainText("240,000₮");
  await expect(table).toContainText("435,000₮");
  await page.reload();
  await expect(table).toContainText("435,000₮");
  await page.getByRole("button", { name: "Бүгдийг арилгах" }).click();
  await expect(page.getByText("Харьцуулах бараа алга")).toBeVisible();
});
