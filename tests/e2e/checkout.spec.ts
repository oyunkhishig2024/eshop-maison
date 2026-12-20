// Seed өгөгдөлтэй хөгжүүлэлтийн DB, VERIFY_MN_MODE=mock. Өөрийн захиалгыг устгаж, нөөцийг буцаана.
import { Pool } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { field, saved, signUp, testId, text } from "./helpers";

test.describe.configure({ mode: "serial" });
test.skip(process.env.VERIFY_MN_MODE !== "mock", "зөвхөн mock горимд: бодит мөнгө шилжүүлэхгүй");

const run = Date.now();
const emails = { buyer: `e2e-pay-${run}@example.com`, other: `e2e-pay-other-${run}@example.com` };
let pool: Pool;
let buyer: Page;

test.beforeAll(async ({ browser }) => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
  buyer = await (await browser.newContext()).newPage();
});

test.afterAll(async () => {
  const users = `select id from neon_auth."user" where email = any($1)`;
  const list = [Object.values(emails)];
  // Цуцлагдаагүй захиалгын нөөц хасагдсан хэвээр тул буцаана.
  await pool.query(
    `update product_variants v set stock = v.stock + t.qty from (
       select i.variant_id, sum(i.qty)::int qty from order_items i join orders o on o.id = i.order_id
       where o.user_id in (${users}) and o.status <> 'cancelled' group by i.variant_id) t where v.id = t.variant_id`,
    list,
  );
  await pool.query(`delete from payment_events where invoice_id in (select p.invoice_id from payments p join orders o on o.id = p.order_id where o.user_id in (${users}))`, list);
  await pool.query(`delete from orders where user_id in (${users})`, list);
  await pool.query(`delete from rate_limits where split_part(key, ':', 2) in (select id::text from neon_auth."user" where email = any($1))`, list);
  await pool.query(`delete from neon_auth."user" where email = any($1)`, list);
  await pool.end();
});

const stockOf = async (sku: string) => (await pool.query<{ stock: number }>("select stock from product_variants where sku = $1", [sku])).rows[0].stock;
const bagButton = (page: Page, count: number) => page.getByRole("button", { name: `Сагс нээх, ${count} бараа` });
const heading = (page: Page, name: string) => page.getByRole("heading", { name });

async function addMug(page: Page) {
  await page.goto("/products/speckled-mug-set");
  await saved(page, () => page.getByRole("button", { name: "Сагсанд хийх", exact: true }).click());
}

async function fillCheckout(page: Page) {
  await field(page, "Утас").fill("99112233");
  await field(page, "Дүүрэг").selectOption("Сүхбаатар");
  await field(page, "Хороо").fill("1");
  await field(page, "Дэлгэрэнгүй хаяг").fill("5-р байр, 12 тоот");
  await page.getByRole("button", { name: "QPay-ээр төлөх" }).click();
  await page.waitForURL(/\/checkout\/pay\/\d+$/);
  return Number(page.url().split("/").pop());
}

let paidOrder: number;
let mugSku: string;

test("зочныг checkout-оос нэвтрэх рүү; нэвтрээд захиалж, QPay-ээр төлөх", async () => {
  await buyer.goto("/checkout");
  await expect(buyer).toHaveURL(/\/auth\/sign-in\?next=%2Fcheckout/);
  await signUp(buyer, emails.buyer, "/cart");
  await addMug(buyer);
  mugSku = (await pool.query<{ sku: string }>("select v.sku from product_variants v join products p on p.id = v.product_id where p.slug = 'speckled-mug-set'")).rows[0].sku;
  const before = await stockOf(mugSku);

  await buyer.goto("/checkout");
  await expect(testId(buyer, "checkout-total")).toHaveText("151,000₮");
  await buyer.getByRole("button", { name: "QPay-ээр төлөх" }).click();
  await expect(text(buyer, "8 оронтой утасны дугаар оруулна уу")).toBeVisible();
  await expect(field(buyer, "Нэр")).toHaveValue("Тест Хэрэглэгч"); // алдааны дараа форм цэвэрлэгдэхгүй
  await text(buyer, "Шуурхай", { exact: true }).click();
  await expect(testId(buyer, "checkout-total")).toHaveText("157,000₮");
  await text(buyer, "Стандарт", { exact: true }).click();
  paidOrder = await fillCheckout(buyer);

  await expect(buyer.getByRole("img", { name: "QPay QR код" })).toBeVisible();
  await expect(text(buyer, "151,000₮")).toBeVisible();
  await expect(text(buyer, "«БАТУ МАЙНД»")).toBeVisible();
  expect(await stockOf(mugSku)).toBe(before - 1);

  await buyer.getByRole("button", { name: "Төлбөр шалгах" }).click();
  await expect(text(buyer, "Төлбөр хараахан баталгаажаагүй байна")).toBeVisible();

  await buyer.goto("/account/orders");
  await buyer.getByRole("link", { name: "Төлбөр үргэлжлүүлэх" }).click();
  await buyer.getByRole("button", { name: "Төлсөн гэж дуурайх" }).click();
  await expect(heading(buyer, "Төлбөр баталгаажлаа")).toBeVisible();
  await expect(buyer).toHaveURL(new RegExp(`/checkout/success\\?order=${paidOrder}$`));
  await expect(bagButton(buyer, 0)).toBeVisible();
  expect(await stockOf(mugSku)).toBe(before - 1);

  await buyer.goto("/account/orders");
  await expect(buyer.getByRole("link", { name: new RegExp(`ORD-${paidOrder}.*Төлөгдсөн.*151,000₮`) })).toBeVisible();

  // Төлбөрийн баталгаажуулалттай хамт нэг л баталгаажуулах и-мэйл дараалалд орно (callback, polling, success хуудас зэрэг дуудсан ч).
  // @example.com хаяг руу бодитоор илгээхгүй: "skipped".
  const mails = (await pool.query<{ kind: string; ref: string; status: string }>("select kind, ref, status from email_log where order_id = $1 order by id", [paidOrder])).rows;
  expect(mails).toEqual([{ kind: "confirmation", ref: `order:${paidOrder}`, status: "skipped" }]);
});

test("цуцлахад нөөц буцаж, сагс хэвээр; төлөөгүй оролдлого жагсаалтад үлдэхгүй", async () => {
  await addMug(buyer);
  const before = await stockOf(mugSku);
  await buyer.goto("/checkout");
  const orderId = await fillCheckout(buyer);
  expect(await stockOf(mugSku)).toBe(before - 1);
  await buyer.getByRole("button", { name: "Захиалга цуцлах" }).click();
  await expect(heading(buyer, "Захиалга цуцлагдлаа")).toBeVisible();
  // Төлөөгүй, цуцалсан захиалгад и-мэйл үүсэхгүй
  expect((await pool.query("select 1 from email_log where order_id = $1", [orderId])).rowCount).toBe(0);
  expect(await stockOf(mugSku)).toBe(before);
  await expect(bagButton(buyer, 1)).toBeVisible();
  await buyer.goto("/account/orders");
  await expect(text(buyer, `ORD-${paidOrder}`)).toBeVisible();
  await expect(buyer.getByText(`ORD-${orderId}`)).toHaveCount(0);
});

test("бусдын төлбөр, success хуудас, статус нээгдэхгүй; нууцгүй endpoint 401", async ({ browser, request }) => {
  const other = await (await browser.newContext()).newPage();
  await signUp(other, emails.other, "/account");
  for (const path of [`/checkout/pay/${paidOrder}`, `/checkout/success?order=${paidOrder}`]) {
    await other.goto(path);
    await expect(other.getByText("151,000₮")).toHaveCount(0);
    await expect(heading(other, "Төлбөр баталгаажлаа")).toHaveCount(0);
  }
  expect((await other.request.get(`/api/payments/${paidOrder}/status`)).status()).toBe(404);
  expect((await request.get(`/api/payments/${paidOrder}/status`)).status()).toBe(401);
  expect((await request.get(`/api/verify/qpay/callback?order=${paidOrder}&invoiceId=x&status=PAID`)).status()).toBe(401);
  expect((await request.get("/api/cron/reconcile")).status()).toBe(401);
  await other.context().close();
});

test("админ 100₮-ийн туршилтын төлбөр хийнэ", async () => {
  await pool.query(`update neon_auth."user" set role = 'admin' where email = $1`, [emails.buyer]);
  await buyer.goto("/admin");
  await buyer.getByRole("button", { name: "100₮-ийн туршилтын төлбөр" }).click();
  await buyer.waitForURL(/\/checkout\/pay\/\d+$/);
  await expect(text(buyer, "100₮", { exact: true })).toBeVisible();
  await buyer.getByRole("button", { name: "Төлсөн гэж дуурайх" }).click();
  await expect(heading(buyer, "Төлбөр баталгаажлаа")).toBeVisible();
});
