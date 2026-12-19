// Хөгжүүлэлтийн DB дээр жинхэнэ Neon Auth-аар. Өөрийн хэрэглэгч, бараа, захиалгыг л үүсгэж, устгана.
import { Pool } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { field, signUp, text } from "./helpers";

test.describe.configure({ mode: "serial" });

const run = Date.now();
const email = `e2e-acct-${run}@example.com`;
const slug = `e2e-rv-${run}`;
let pool: Pool;
let page: Page;
let productId: number;
let deliveredId: number;
let shippedId: number;
const orderIds: number[] = [];

test.beforeAll(async ({ browser }) => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
  page = await (await browser.newContext()).newPage();
});

test.afterAll(async () => {
  await pool.query("delete from orders where id = any($1::int[])", [orderIds]);
  await pool.query("delete from products where slug = $1", [slug]);
  await pool.query('delete from neon_auth."user" where email = $1', [email]);
  await pool.end();
});

const q = async <T,>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[];

async function makeOrder(status: string, events: string[]) {
  const { rows } = await pool.query<{ id: number }>(
    `insert into orders (user_id, email, phone, status, subtotal_mnt, shipping_mnt, total_mnt, shipping_address)
     select id, email, '99112233', $2, 100000, 0, 100000, '{"name":"Туршилт","phone":"99112233","city":"Улаанбаатар","district":"Сүхбаатар","khoroo":"3","detail":"7-р байр"}'::jsonb from neon_auth."user" where email = $1 returning id`,
    [email, status],
  );
  const id = rows[0].id;
  orderIds.push(id);
  await pool.query(`insert into order_items (order_id, product_id, name, sku, image_url, unit_price_mnt, qty) values ($1, $2, $3, $4, '/images/p-speckled-mug-set.jpg', 100000, 1)`, [id, productId, `Туршилтын бараа ${run}`, `RV-${id}`]);
  for (const e of events) await pool.query("insert into order_events (order_id, status) values ($1, $2)", [id, e]);
  return id;
}

test("профайл: нэрийг засна, имэйл өөрчлөгдөхгүй", async () => {
  await signUp(page, email, "/account");
  productId = (await q<{ id: number }>(`insert into products (slug, name, category_id, status) values ($1, $2, (select id from categories limit 1), 'draft') returning id`, [slug, `Туршилтын бараа ${run}`]))[0].id;
  deliveredId = await makeOrder("delivered", ["pending", "paid", "delivered"]);
  shippedId = await makeOrder("shipped", ["pending", "paid", "shipped"]);

  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Миний бүртгэл" })).toBeVisible();
  await expect(field(page, "Имэйл")).toHaveAttribute("readonly", "");
  await expect(page.getByRole("button", { name: "Хадгалах" })).toBeDisabled();
  await field(page, "Нэр").fill("Hannah Wells");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(text(page, "Нэрийг хадгаллаа")).toBeVisible();
  expect((await q<{ name: string }>('select name from neon_auth."user" where email = $1', [email]))[0].name).toBe("Hannah Wells");

  await field(page, "Нэр").fill("a");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("2-оос дээш");

  await expect(text(page, "Сүүлийн хүргэх хаяг")).toBeVisible();
  await expect(text(page, "7-р байр")).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(`ORD-${deliveredId}`) })).toBeVisible();
});

test("сэтгэгдэл: зөвхөн хүргэгдсэн захиалгад; нэр товчлогдож, засвар нэг мөр үлдээнэ", async () => {
  await page.goto(`/account/orders/${shippedId}`);
  await expect(page.getByRole("heading", { name: `ORD-${shippedId}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сэтгэгдэл бичих" })).toHaveCount(0);

  await page.goto(`/account/orders/${deliveredId}`);
  await page.getByRole("button", { name: "Сэтгэгдэл бичих" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Нийтлэх" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Од сонгоно уу");

  await dialog.locator('label:has(input[aria-label="4 од"])').click();
  await field(dialog, "Гарчиг").fill("Сайхан бараа");
  await field(dialog, "Сэтгэгдэл").fill("Хийц чанар нь маш сайн, баярлалаа.");
  await dialog.getByRole("button", { name: "Нийтлэх" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Сэтгэгдлээ засах" })).toBeVisible();

  const rows = await q<{ author_name: string; rating: number }>("select author_name, rating from reviews where product_id = $1", [productId]);
  expect(rows).toEqual([{ author_name: "Hannah W.", rating: 4 }]);
  expect((await q<{ rating_avg: number; rating_count: number }>("select rating_avg, rating_count from products where id = $1", [productId]))[0]).toEqual({ rating_avg: 4, rating_count: 1 });

  await page.getByRole("button", { name: "Сэтгэгдлээ засах" }).click();
  await page.getByRole("dialog").locator('label:has(input[aria-label="2 од"])').click();
  await page.getByRole("dialog").getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(async () => (await q<{ rating: number }>("select rating from reviews where product_id = $1", [productId])).map((r) => r.rating)).toEqual([2]);
  expect((await q<{ rating_avg: number; rating_count: number }>("select rating_avg, rating_count from products where id = $1", [productId]))[0]).toEqual({ rating_avg: 2, rating_count: 1 });
});

test("бүртгэл устгах: имэйл таарахгүй бол боломжгүй, төлбөр хүлээж буй захиалгатай бол татгалзана, дараа нь бүгд устна", async () => {
  const pendingId = await makeOrder("pending", ["pending"]);
  await page.goto("/account");
  await page.getByRole("button", { name: "Бүртгэл устгах" }).click();
  const dialog = page.getByRole("alertdialog");
  const confirm = dialog.getByRole("button", { name: "Бүртгэлийг устгах" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/имэйл хаягаа/).fill("wrong@example.com");
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/имэйл хаягаа/).fill(email.toUpperCase());
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("Төлбөр хүлээж буй захиалга");
  expect(await q("select 1 from neon_auth.\"user\" where email = $1", [email])).toHaveLength(1);

  await pool.query("delete from orders where id = $1", [pendingId]);
  await confirm.click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("link", { name: "Нэвтрэх" }).first()).toBeVisible();

  expect(await q('select 1 from neon_auth."user" where email = $1', [email])).toHaveLength(0);
  expect(await q("select 1 from reviews where product_id = $1", [productId])).toHaveLength(0);
  // Захиалга үлдэж, хэрэглэгчтэй холбогдохоо болсон
  const kept = await q<{ user_id: string | null }>("select user_id from orders where id = any($1::int[])", [[deliveredId, shippedId]]);
  expect(kept).toEqual([{ user_id: null }, { user_id: null }]);

  await page.goto("/account");
  await page.waitForURL((url) => url.pathname === "/auth/sign-in");
});
