// Хөгжүүлэлтийн DB дээр жинхэнэ Neon Auth-аар. Өөрийн бараа, захиалга, хэрэглэгчийг л үүсгэж, устгана.
import { Pool } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import { field, saved, signUp, text } from "./helpers";

test.describe.configure({ mode: "serial" });

const run = Date.now();
const emails = { admin: `e2e-admin-${run}@example.com`, user: `e2e-admin-user-${run}@example.com` };
const sku = `E2E-${run}`;
let pool: Pool;
let admin: Page;
let productId: number;
let variantId: number;
let orderId: number;
let itemId: number;

test.beforeAll(async ({ browser }) => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
  admin = await (await browser.newContext()).newPage();
});

test.afterAll(async () => {
  await pool.query("delete from orders where id = $1", [orderId]);
  await pool.query("delete from products where id = $1", [productId]);
  await pool.query('delete from neon_auth."user" where email = any($1::text[])', [Object.values(emails)]);
  await pool.end();
});

const row = async <T,>(query: string, params: unknown[] = []) => (await pool.query(query, params)).rows[0] as T;

test("админ биш хүн админ хуудас, CSV авч чадахгүй", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signUp(page, emails.user, "/");
  for (const path of ["/admin/orders", "/admin/inventory"]) {
    await page.goto(path);
    await page.waitForURL((url) => url.pathname === "/");
  }
  const csv = await page.request.get("/api/admin/export?kind=orders&from=2026-01-01&to=2026-01-31");
  expect(csv.status()).toBe(403);
  const anonymous = await (await browser.newContext()).request.get("/api/admin/export?kind=orders&from=2026-01-01&to=2026-01-31");
  expect(anonymous.status()).toBe(401);
});

test("админ: захиалгыг бэлтгэж, илгээж, хэсэгчлэн буцааж, нөөц, CSV-г шалгана", async () => {
  await signUp(admin, emails.admin, "/");
  await pool.query(`update neon_auth."user" set role = 'admin' where email = $1`, [emails.admin]);

  // Өөрийн бараа (draft: дэлгүүрийн кэштэй каталогт орохгүй), төлөгдсөн захиалга (нөөц 5, 2 ширхэг захиалсан → 3)
  productId = (await row<{ id: number }>(`insert into products (slug, name, category_id, status) values ($1, $2, (select id from categories limit 1), 'draft') returning id`, [`e2e-${run}`, `Туршилтын бараа ${run}`])).id;
  variantId = (await row<{ id: number }>(`insert into product_variants (product_id, sku, price_mnt, stock) values ($1, $2, 50000, 3) returning id`, [productId, sku])).id;
  orderId = (
    await row<{ id: number }>(
      `insert into orders (user_id, email, phone, status, subtotal_mnt, shipping_mnt, total_mnt, tax_mnt, shipping_address)
       select id, email, '99112233', 'paid', 100000, 6000, 106000, 9636, '{"name":"Туршилтын Хэрэглэгч","phone":"99112233","city":"Улаанбаатар","district":"Сүхбаатар","khoroo":"1","detail":"5-р байр"}'::jsonb
       from neon_auth."user" where email = $1 returning id`,
      [emails.user],
    )
  ).id;
  itemId = (await row<{ id: number }>(`insert into order_items (order_id, product_id, variant_id, name, sku, image_url, unit_price_mnt, qty) values ($1, $2, $3, $4, $5, '/images/p-speckled-mug-set.jpg', 50000, 2) returning id`, [orderId, productId, variantId, `Туршилтын бараа ${run}`, sku])).id;
  await pool.query(`insert into order_events (order_id, status, note) values ($1, 'paid', 'Төлбөр баталгаажлаа')`, [orderId]);
  await pool.query(`insert into payments (order_id, invoice_id, idempotency_key, request_body, amount_mnt, status, paid_at) values ($1, $2, $3, '{}', 106000, 'paid', now())`, [orderId, `e2e-inv-${run}`, `e2e-key-${run}`]);
  const no = `ORD-${orderId}`;

  await test.step("самбар болон жагсаалт", async () => {
    await admin.goto("/admin");
    await expect(admin.getByRole("heading", { name: "Самбар", exact: true })).toBeVisible();
    await expect(text(admin, "Шилдэг 5 бараа")).toBeVisible();
    await admin.goto("/admin/orders?tab=unfulfilled");
    await expect(admin.getByRole("link", { name: no })).toBeVisible();
    await admin.goto(`/admin/orders?q=${no}`);
    await expect(admin.getByRole("link", { name: no })).toBeVisible();
    await admin.goto(`/admin/orders?tab=cancelled&q=${no}`);
    await expect(admin.getByRole("link", { name: no })).toHaveCount(0);
  });

  await test.step("нэг алхмаар урагшилна", async () => {
    await admin.goto(`/admin/orders/${orderId}`);
    await expect(admin.getByRole("button", { name: "Хүргэгдсэн болгох" })).toHaveCount(0);
    await saved(admin, () => admin.getByRole("button", { name: "Бэлтгэж эхлэх" }).click());
    await expect(admin.getByRole("button", { name: "Илгээсэн болгох" })).toBeVisible();
    await field(admin, "Жолооч / үйлчилгээ").fill("Өөрийн жолооч");
    await field(admin, "Хяналтын дугаар").fill("T-77");
    await saved(admin, () => admin.getByRole("button", { name: "Илгээсэн болгох" }).click());
    await expect(admin.getByRole("button", { name: "Хүргэгдсэн болгох" })).toBeVisible();
    expect(await row<{ status: string; carrier: string }>("select status, carrier from orders where id = $1", [orderId])).toMatchObject({ status: "shipped", carrier: "Өөрийн жолооч" });
  });

  await test.step("и-мэйл: илгээсэн төлөвөөр дараалалд орно; туршилтын хаяг руу бодитоор илгээхгүй, үүнийг үнэн зөв харуулна", async () => {
    // processing → shipped хоёр удаа шилжсэн: зөвхөн shipped и-мэйл үүснэ (processing-д и-мэйл байхгүй).
    const load = async () => (await pool.query<{ kind: string; status: string; error: string | null }>("select kind, status, error from email_log where order_id = $1 order by id", [orderId])).rows;
    // Илгээлт хариуны дараа (after) явдаг тул дуустал хүлээнэ.
    await expect.poll(async () => (await load())[0]?.status, { timeout: 15_000 }).toBe("skipped");
    const kinds = await load();
    expect(kinds.map((k) => k.kind)).toEqual(["shipped"]);
    expect(kinds[0]).toMatchObject({ status: "skipped" });
    expect(kinds[0].error).toContain("Туршилтын хаяг");

    await admin.goto(`/admin/orders/${orderId}`);
    const card = admin.locator("section").filter({ has: admin.getByRole("heading", { name: "И-мэйл" }) }).filter({ visible: true });
    await expect(text(card, "Хүргэлтэд гарсан")).toBeVisible();
    await expect(text(card, "Илгээгээгүй")).toBeVisible();
    // «Илгээсэн» гэж худлаа харуулахгүй
    await expect(card.getByText("Илгээсэн", { exact: true })).toHaveCount(0);

    await saved(admin, () => card.getByRole("button", { name: "Баталгаажуулах и-мэйл дахин илгээх" }).click());
    await expect(text(admin, /Илгээгдсэнгүй: Туршилтын хаяг/)).toBeVisible();
    const after = (await pool.query<{ kind: string; ref: string; status: string }>("select kind, ref, status from email_log where order_id = $1 and kind = 'confirmation'", [orderId])).rows;
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ ref: `order:${orderId}:r0`, status: "skipped" });
  });

  await test.step("буцаалт: хэтэрсэн дүн татгалзагдана, хэсэгчлэн буцааж нөөцөд нэмнэ", async () => {
    await admin.getByRole("button", { name: "Буцаалт бүртгэх" }).click();
    const dialog = admin.getByRole("dialog");
    await expect(dialog.getByText("Энэ товч мөнгө шилжүүлэхгүй")).toBeVisible();
    await field(dialog, "Дүн (₮)").fill("106001");
    await field(dialog, "Шалтгаан").fill("Гэмтэлтэй");
    await field(dialog, "Гүйлгээний дугаар").fill(`E2E-${run}-1`);
    await dialog.getByRole("button", { name: "Буцаалтыг бүртгэх" }).click();
    await expect(dialog.getByRole("alert")).toContainText("үлдэгдэл");

    await field(dialog, "Дүн (₮)").fill("50000");
    await dialog.getByLabel(`Туршилтын бараа ${run}`).fill("1");
    await saved(admin, () => dialog.getByRole("button", { name: "Буцаалтыг бүртгэх" }).click());
    await expect(admin.getByRole("dialog")).toHaveCount(0);
    await expect(text(admin, "Хэсэгчлэн буцаагдсан").first()).toBeVisible();
    await expect(text(admin, `E2E-${run}-1`).first()).toBeVisible();

    expect(await row<{ status: string; refunded_mnt: number }>("select status, refunded_mnt from orders where id = $1", [orderId])).toMatchObject({ status: "partially_refunded", refunded_mnt: 50_000 });
    expect((await row<{ stock: number }>("select stock from product_variants where id = $1", [variantId])).stock).toBe(4);
    expect((await row<{ restocked_qty: number }>("select restocked_qty from order_items where id = $1", [itemId])).restocked_qty).toBe(1);
    const refundMail = (await pool.query<{ ref: string; status: string }>("select ref, status from email_log where order_id = $1 and kind = 'refunded'", [orderId])).rows;
    expect(refundMail).toHaveLength(1);
    expect(refundMail[0].ref).toMatch(/^refund:\d+$/);
    // Буцаалтын дараа ч хүргэлтийн шат ухрахгүй
    await expect(admin.getByRole("button", { name: "Хүргэгдсэн болгох" })).toBeVisible();
  });

  await test.step("нөөцийг талбараас гарахад хадгална", async () => {
    await admin.goto(`/admin/inventory?q=${sku}`);
    const input = admin.getByLabel(/нөөц$/);
    await expect(input).toHaveValue("4");
    await input.fill("9");
    await saved(admin, () => input.blur());
    await expect(text(admin, "Нөөцийг хадгаллаа")).toBeVisible();
    expect((await row<{ stock: number }>("select stock from product_variants where id = $1", [variantId])).stock).toBe(9);

    // Хэн нэгэн хооронд нь өөрчилбөл дарж бичихгүй
    await pool.query("update product_variants set stock = 2 where id = $1", [variantId]);
    await input.fill("20");
    await saved(admin, () => input.blur());
    await expect(text(admin, "Нөөц өөрчлөгдсөн байна")).toBeVisible();
    expect((await row<{ stock: number }>("select stock from product_variants where id = $1", [variantId])).stock).toBe(2);
    await expect(input).toHaveValue("2");
  });

  await test.step("CSV: BOM, толгой, захиалга", async () => {
    const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
    const response = await admin.request.get(`/api/admin/export?kind=orders&from=${today}&to=${today}`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/csv");
    expect(response.headers()["content-disposition"]).toContain(`maison-orders-${today}_${today}.csv`);
    const body = await response.body();
    expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const csv = body.toString("utf8");
    expect(csv).toContain("order,paid_at,status");
    expect(csv).toContain(`ORD-${orderId},`);
    expect(csv).toContain("e2e-inv-");
    expect((await admin.request.get("/api/admin/export?kind=orders&from=2026-02-30&to=2026-03-01")).status()).toBe(400);
    expect((await admin.request.get("/api/admin/export?kind=orders&from=2024-01-01&to=2026-03-01")).status()).toBe(400);
    const refunds = await (await admin.request.get(`/api/admin/export?kind=refunds&from=${today}&to=${today}`)).text();
    expect(refunds).toContain(`E2E-${run}-1`);
  });
});
