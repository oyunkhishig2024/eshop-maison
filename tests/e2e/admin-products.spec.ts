// Хөгжүүлэлтийн DB дээр жинхэнэ Neon Auth-аар. ImageKit-ийн байршуулалтыг (upload.imagekit.io) хуурамчаар хариулж,
// гарын үсгийн endpoint-ийг жинхэнээр шалгана: тест ImageKit-д файл үлдээхгүй. Өөрийн бараа, хэрэглэгчийг л устгана.
import { Pool } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { signUp, text } from "./helpers";

test.describe.configure({ mode: "serial" });

const run = Date.now();
const emails = { admin: `e2e-prod-admin-${run}@example.com`, user: `e2e-prod-user-${run}@example.com` };
const slug = `e2e-p-${run}`;
const name = `Туршилтын цамц ${run}`;
const endpoint = (process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ?? "https://ik.imagekit.io/test").replace(/\/+$/, "");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
let pool: Pool;
let admin: Page;
let uploads = 0;

test.beforeAll(async ({ browser }) => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
  admin = await (await browser.newContext()).newPage();
  await admin.route("https://upload.imagekit.io/**", (route) => {
    uploads++;
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ fileId: `f${uploads}`, name: `e2e-${uploads}.png`, url: `${endpoint}/maison/products/e2e-${run}-${uploads}.png` }) });
  });
});

test.afterAll(async () => {
  await pool.query("delete from products where slug like $1", [`e2e-p-${run}%`]);
  await pool.query('delete from neon_auth."user" where email = any($1::text[])', [Object.values(emails)]);
  await pool.end();
});

const q = async <T,>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[];
const bySlug = async () => (await q<{ id: number; status: string }>("select id, status from products where slug = $1", [slug]))[0];
const save = (page: Page) => page.getByRole("button", { name: "Хадгалах", exact: true });

test("админ биш хүнд бараа засах хуудас, ImageKit гарын үсэг өгөхгүй", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  expect((await page.request.get("/api/imagekit/auth")).status()).toBe(401);
  await signUp(page, emails.user, "/");
  for (const path of ["/admin/products", "/admin/products/new"]) {
    await page.goto(path);
    await page.waitForURL((url) => url.pathname === "/");
  }
  expect((await page.request.get("/api/imagekit/auth")).status()).toBe(403);
});

test("ImageKit гарын үсэг: админд, нууц түлхүүргүйгээр", async () => {
  await signUp(admin, emails.admin, "/");
  await q(`update neon_auth."user" set role = 'admin' where email = $1`, [emails.admin]);
  const response = await admin.request.get("/api/imagekit/auth");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(Object.keys(body).sort()).toEqual(["expire", "publicKey", "signature", "token", "urlEndpoint"]);
  expect(body.signature).toMatch(/^[0-9a-f]{40}$/);
  const left = body.expire - Date.now() / 1000;
  expect(left).toBeGreaterThan(0);
  expect(left).toBeLessThanOrEqual(600);
  expect(JSON.stringify(body)).not.toContain(process.env.IMAGEKIT_PRIVATE_KEY!);
});

test("шинэ бараа: зураг байршуулж, дараалал солиж, хувилбартай хадгална", async () => {
  await admin.goto("/admin/products/new");
  await admin.locator("#p-name").fill(name);
  await expect(admin.locator("#p-slug")).toHaveValue(/^[a-z0-9-]+$/); // нэрнээс автоматаар
  await admin.locator("#p-slug").fill(slug);
  await admin.locator("#p-desc").fill("Туршилтын тайлбар");

  await admin.locator("#image-input").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: PNG },
    { name: "b.png", mimeType: "image/png", buffer: PNG },
  ]);
  const images = admin.getByTestId("media-image");
  await expect(images).toHaveCount(2);
  await images.nth(0).getByLabel(/тайлбар \(alt\)/).fill("A");
  await images.nth(1).getByLabel(/тайлбар \(alt\)/).fill("B");
  await admin.getByRole("button", { name: "Зураг 2-ийг урагш" }).click();

  // буруу төрөл, том файл татгалзагдана
  await admin.locator("#image-input").setInputFiles({ name: "x.gif", mimeType: "image/gif", buffer: PNG });
  await expect(text(admin, /форматтай байх ёстой/).first()).toBeVisible();
  await expect(images).toHaveCount(2);

  await admin.getByRole("button", { name: "Хувилбар нэмэх" }).click();
  await admin.getByLabel("Хувилбар 1: SKU").fill(`E2E-${run}`);
  await admin.getByLabel("Хувилбар 1: үнэ", { exact: true }).fill("50000");
  await admin.getByLabel("Хувилбар 1: нөөц").fill("4");

  await save(admin).click();
  await admin.waitForURL(/\/admin\/products\/\d+$/);
  const p = await bySlug();
  expect(p.status).toBe("draft");
  expect((await q<{ alt: string }>("select alt from product_media where product_id = $1 order by position", [p.id])).map((m) => m.alt)).toEqual(["B", "A"]);
  expect(await q<{ sku: string; stock: number; price_mnt: number }>("select sku, stock, price_mnt from product_variants where product_id = $1", [p.id])).toEqual([{ sku: `E2E-${run}`, stock: 4, price_mnt: 50000 }]);
});

test("нөөц: хэн нэгэн хооронд нь өөрчилсөн бол дарж бичихгүй; өөрчлөөгүй бол нөөцөд хүрэхгүй", async () => {
  const { id } = await bySlug();
  await admin.goto(`/admin/products/${id}`);
  await expect(admin.getByLabel("Хувилбар 1: нөөц")).toHaveValue("4");
  await q("update product_variants set stock = 2 where product_id = $1", [id]); // хэн нэгэн хоёр ширхэг худалдан авлаа... (нөөц 2 болсон)
  await admin.getByLabel("Хувилбар 1: нөөц").fill("9");
  await save(admin).click();
  await expect(admin.locator("main").getByRole("alert")).toContainText("нөөц өөрчлөгдсөн");
  expect((await q<{ stock: number }>("select stock from product_variants where product_id = $1", [id]))[0].stock).toBe(2);

  // Нөөцөд хүрээгүй засвар (үнэ) хадгалагдаж, хооронд нь өөрчлөгдсөн нөөц хэвээр
  await admin.goto(`/admin/products/${id}`);
  await q("update product_variants set stock = 1 where product_id = $1", [id]);
  await admin.getByLabel("Хувилбар 1: үнэ", { exact: true }).fill("55000");
  await save(admin).click();
  await expect.poll(async () => (await q<{ stock: number; price_mnt: number }>("select stock, price_mnt from product_variants where product_id = $1", [id]))[0]).toEqual({ stock: 1, price_mnt: 55000 });
});

test("slug давхцвал татгалзана; нийтэлж, дэлгүүрт харагдаад, архивлахад алга болно", async () => {
  await admin.goto("/admin/products/new");
  await admin.locator("#p-name").fill(`Давхар ${run}`);
  await admin.locator("#p-slug").fill(slug);
  await admin.getByRole("button", { name: "Хувилбар нэмэх" }).click();
  await admin.getByLabel("Хувилбар 1: SKU").fill(`E2E-${run}-2`);
  await admin.getByLabel("Хувилбар 1: үнэ", { exact: true }).fill("1000");
  await save(admin).click();
  await expect(admin.locator("main").getByRole("alert")).toContainText("slug");
  expect(await q("select 1 from products where slug = $1 and name like 'Давхар%'", [slug])).toHaveLength(0);

  const { id } = await bySlug();
  await admin.goto(`/admin/products/${id}`);
  await admin.getByRole("button", { name: "Хадгалаад нийтлэх" }).click();
  await expect(admin.getByRole("button", { name: "Хадгалаад нийтлэх" })).toHaveCount(0);
  expect((await bySlug()).status).toBe("active");

  await admin.goto(`/products/${slug}`);
  await expect(admin.getByRole("heading", { name })).toBeVisible();

  await admin.goto(`/admin/products/${id}`);
  await admin.getByRole("button", { name: "Архивлах" }).click();
  await expect(admin.getByRole("button", { name: "Архиваас гаргах" })).toBeVisible();
  expect((await bySlug()).status).toBe("archived");
  await admin.goto(`/products/${slug}`);
  await expect(admin.getByRole("heading", { name })).toHaveCount(0);
});

test("жагсаалт: нэр, SKU-гээр хайж, төлвөөр шүүнэ", async () => {
  await admin.goto(`/admin/products?q=E2E-${run}`);
  await expect(admin.getByRole("link", { name: new RegExp(name) })).toBeVisible();
  await admin.goto(`/admin/products?status=active&q=${slug}`);
  await expect(admin.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
  await admin.goto(`/admin/products?status=archived&q=${slug}`);
  await expect(admin.getByRole("link", { name: new RegExp(name) })).toBeVisible();
});
