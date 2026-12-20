// STYLIST_MODE=mock (scripts/e2e.mjs): OpenAI, Fingerprint дуудахгүй. Эрхийн тооллого бодит DB дээр.
import { Pool } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { signUp, testId, text } from "./helpers";

const run = Date.now();
const email = `e2e-stylist-${run}@example.com`;
const apiVisitor = `e2e${run}parallel`;
const uiVisitors: string[] = [];
let pool: Pool;

test.beforeAll(() => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
});

test.afterAll(async () => {
  await pool.query("delete from ai_usage where visitor_id = any($1::text[])", [[`mock:${apiVisitor}`, ...uiVisitors.map((v) => `mock:${v}`)]]);
  // Энэ IP-ийн цагийн хязгаар дараагийн ажиллуулалтад саад болохгүй.
  await pool.query("delete from rate_limits where key like 'chat%:ip:%'");
  await pool.query("delete from orders where email = $1", [email]);
  await pool.query('delete from neon_auth."user" where email = $1', [email]);
  await pool.end();
});

const dialog = (page: Page) => page.getByRole("dialog", { name: "Stylist чат" });
const openChat = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Stylist чат нээх" }).click();
  await expect(dialog(page)).toBeVisible();
};
async function ask(page: Page, message: string) {
  await dialog(page).getByLabel("Мессеж").fill(message);
  await dialog(page).getByRole("button", { name: "Илгээх" }).click();
}
const trackVisitor = async (page: Page) => uiVisitors.push(await page.evaluate(() => localStorage.getItem("stylist-visitor")!));

test("чат нээгдэж, асуулт илгээхэд хариулт ба барааны карт гарч, эрх хасагдана", async ({ page }) => {
  await openChat(page);
  await expect(text(dialog(page), "Maison-ы stylist")).toBeVisible();
  await expect(testId(page, "stylist-credits")).toHaveText("Өнөөдөр 3/3 үнэгүй мессеж үлдсэн");

  await ask(page, "аяга");
  await expect(text(dialog(page), /\[mock\].*тохирох/)).toBeVisible();
  const card = dialog(page).locator('a[href^="/products/"]').first();
  await expect(card).toBeVisible();
  await expect(testId(page, "stylist-credits")).toHaveText("Өнөөдөр 2/3 үнэгүй мессеж үлдсэн");
  await trackVisitor(page);

  // Карт дээр дарахад барааны хуудас руу орж, чат хаагдана; ярилцлага хадгалагдсан хэвээр.
  const href = await card.getAttribute("href");
  await card.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(dialog(page)).toBeHidden();
  await page.getByRole("button", { name: "Stylist чат нээх" }).click();
  await expect(text(dialog(page), /\[mock\].*тохирох/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
});

test("барааны хуудсан дээрх «Stylist-аас асуух» асуултыг бэлдэж, автоматаар илгээхгүй", async ({ page }) => {
  await page.goto("/products");
  await page.locator('a[href^="/products/"]').first().click();
  await page.getByRole("button", { name: "Stylist-аас асуух" }).click();
  await expect(dialog(page).getByLabel("Мессеж")).toHaveValue(/юутай хослуулбал/);
  await expect(testId(page, "stylist-credits")).toHaveText("Өнөөдөр 3/3 үнэгүй мессеж үлдсэн");
  await trackVisitor(page);
});

test("3 мессежийн дараа эрх дуусч, хуудас дахин ачаалсан ч сэргэхгүй", async ({ page }) => {
  await openChat(page);
  await trackVisitor(page);
  for (const [i, left] of [2, 1, 0].entries()) {
    await ask(page, `аяга ${i}`);
    await expect(testId(page, "stylist-credits")).toHaveText(`Өнөөдөр ${left}/3 үнэгүй мессеж үлдсэн`);
  }
  await expect(text(dialog(page), "Өнөөдрийн үнэгүй мессеж дууслаа")).toBeVisible();
  await expect(dialog(page).getByLabel("Мессеж")).toHaveCount(0);

  await openChat(page);
  await expect(testId(page, "stylist-credits")).toHaveText("Өнөөдөр 0/3 үнэгүй мессеж үлдсэн");
  await expect(dialog(page).getByLabel("Мессеж")).toHaveCount(0);
});

test("нэвтэрсэн хэрэглэгч өөрийн захиалгыг картаар харна; нэвтрээгүй хүн харахгүй", async ({ page, browser }) => {
  await signUp(page, email, "/");
  const { rows } = await pool.query<{ id: number }>(
    `insert into orders (user_id, email, phone, status, subtotal_mnt, shipping_mnt, total_mnt, shipping_address)
     select id, email, '99112233', 'shipped', 100000, 0, 100000, '{"name":"Т","phone":"99112233","city":"Улаанбаатар","district":"Сүхбаатар","khoroo":"3","detail":"7"}'::jsonb from neon_auth."user" where email = $1 returning id`,
    [email],
  );
  const id = rows[0].id;
  await pool.query(`insert into order_items (order_id, name, sku, image_url, unit_price_mnt, qty) values ($1, 'Туршилтын эдлэл', $2, '/images/p-speckled-mug-set.jpg', 100000, 1)`, [id, `ST-${id}`]);

  await openChat(page);
  await trackVisitor(page);
  await ask(page, `ORD-${id} хаана явна вэ?`);
  const orderCard = dialog(page).locator(`a[href="/account/orders/${id}"]`);
  await expect(orderCard).toContainText(`ORD-${id}`);
  await expect(orderCard).toContainText("Хүргэлтэд гарсан");
  await expect(orderCard).toContainText("Туршилтын эдлэл");

  const anon = await (await browser.newContext()).newPage();
  await openChat(anon);
  await trackVisitor(anon);
  await ask(anon, `ORD-${id}`);
  await expect(text(dialog(anon), "Тохирох бараа олдсонгүй")).toBeVisible();
  await expect(dialog(anon).locator(`a[href="/account/orders/${id}"]`)).toHaveCount(0);
  await anon.context().close();
});

test("API: зэрэгцээ 6 хүсэлтээс яг 3 нь эрх авна; буруу хүсэлт татгалзагдана", async ({ request }) => {
  const post = (data: unknown) => request.post("/api/chat", { data });
  const ok = { messages: [{ role: "user", content: "аяга" }], eventId: apiVisitor };

  const statuses = (await Promise.all(Array.from({ length: 6 }, () => post(ok)))).map((r) => r.status()).sort();
  expect(statuses).toEqual([200, 200, 200, 429, 429, 429]);

  const credits = await request.get(`/api/chat?event=${apiVisitor}`);
  expect(await credits.json()).toEqual({ left: 0, limit: 3 });
  expect(credits.headers()["cache-control"]).toContain("no-store");

  const fresh = "e2e" + run + "bad";
  const bad = [
    { ...ok, eventId: fresh, messages: [] },
    { ...ok, eventId: fresh, messages: [{ role: "assistant", content: "сайн уу" }] },
    { ...ok, eventId: fresh, messages: [{ role: "user", content: "x".repeat(2001) }] },
    { ...ok, eventId: fresh, messages: Array.from({ length: 21 }, () => ({ role: "user", content: "а" })) },
    { ...ok, eventId: fresh, messages: [{ role: "system", content: "x" }] },
    { ...ok, eventId: "../x" },
    { messages: ok.messages },
  ];
  for (const body of bad) expect((await post(body)).status(), JSON.stringify(body).slice(0, 80)).toBe(400);
  expect((await request.post("/api/chat", { data: "{not json", headers: { "content-type": "application/json" } })).status()).toBe(400);
  expect((await request.get("/api/chat")).status()).toBe(400);

  // Буруу хүсэлт эрх зарцуулдаггүй.
  const rows = await pool.query("select count(*)::int as n from ai_usage where visitor_id = $1", [`mock:${fresh}`]);
  expect(rows.rows[0].n).toBe(0);
});
