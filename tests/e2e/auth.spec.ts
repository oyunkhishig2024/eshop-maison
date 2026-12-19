// Хөгжүүлэлтийн Neon дээр жинхэнэ Neon Auth-аар ажиллана. Өөрийн үүсгэсэн түр хэрэглэгч, захиалгаа л устгана.
import { Pool } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import { PASSWORD as password, field, signUp, text } from "./helpers";

const run = Date.now();
const emails = { a: `e2e-a-${run}@example.com`, b: `e2e-b-${run}@example.com`, c: `e2e-c-${run}@example.com` };

let pool: Pool;
const orderIds: number[] = [];

test.beforeAll(() => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
});

test.afterAll(async () => {
  await pool.query("delete from orders where id = any($1::int[])", [orderIds]);
  await pool.query('delete from neon_auth."user" where email = any($1::text[])', [Object.values(emails)]);
  await pool.end();
});

async function createOrder(email: string) {
  const { rows } = await pool.query<{ id: number }>(
    `insert into orders (user_id, email, phone, status, subtotal_mnt, total_mnt, shipping_address)
     select id, email, '00000000', 'paid', 145000, 145000, '{}'::jsonb from neon_auth."user" where email = $1 returning id`,
    [email],
  );
  orderIds.push(rows[0].id);
  return rows[0].id;
}

test("нэвтрээгүй хүнийг ?next=-тэй нь нэвтрэх хуудас руу шилжүүлнэ", async ({ page }) => {
  for (const path of ["/admin", "/account", "/account/orders/1001"]) {
    await page.goto(path);
    const url = new URL(page.url());
    expect(url.pathname).toBe("/auth/sign-in");
    expect(url.searchParams.get("next")).toBe(path);
  }
});

test("эрхгүй хэрэглэгч админ болон бусдын захиалгад орохгүй", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await signUp(a, emails.a, "/account/orders");
  expect(new URL(a.url()).pathname).toBe("/account/orders");
  await signUp(b, emails.b, "/account");

  const mine = await createOrder(emails.a);
  const theirs = await createOrder(emails.b);

  await test.step("зөвхөн өөрийн захиалга", async () => {
    await a.goto("/account/orders");
    await expect(text(a, `ORD-${mine}`)).toBeVisible();
    await expect(a.getByText(`ORD-${theirs}`)).toHaveCount(0);
    await a.goto(`/account/orders/${mine}`);
    await expect(a.getByRole("heading", { name: `ORD-${mine}` })).toBeVisible();
    await a.goto(`/account/orders/${theirs}`);
    await expect(a.getByRole("heading", { name: "Захиалга олдсонгүй" })).toBeVisible();
    await expect(a.getByText("145,000₮")).toHaveCount(0);
  });

  await test.step("админ биш бол /admin-аас нүүр рүү", async () => {
    await a.goto("/admin");
    await a.waitForURL((url) => url.pathname === "/");
    await expect(a.getByRole("heading", { name: "Самбар" })).toHaveCount(0);
  });

  await test.step("role өөрчлөлт дахин нэвтрэхгүйгээр шууд үйлчилнэ", async () => {
    await pool.query(`update neon_auth."user" set role = 'admin' where email = $1`, [emails.a]);
    await a.goto("/admin");
    await expect(a.getByRole("heading", { name: "Самбар", exact: true })).toBeVisible();
    await pool.query(`update neon_auth."user" set role = 'user' where email = $1`, [emails.a]);
    await a.goto("/admin");
    await a.waitForURL((url) => url.pathname === "/");
  });

  await test.step("гарсны дараа хамгаалагдсан хуудас нээгдэхгүй; гадагш чиглэсэн ?next= үл тоомсорлоно", async () => {
    await a.goto("/account");
    await a.getByRole("button", { name: "Гарах" }).click();
    await a.waitForURL((url) => url.pathname === "/");
    await a.goto("/account");
    await a.waitForURL((url) => url.pathname === "/auth/sign-in");

    await a.goto("/auth/sign-in?next=%2F%09%2Fevil.example");
    await field(a, "Имэйл").fill(emails.a);
    await field(a, "Нууц үг").fill(password);
    await a.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
    await a.waitForURL((url) => url.pathname === "/account");
    expect(new URL(a.url()).host).toBe("localhost:3100");
  });
});

test("хуучирсан session, кэш cookie дууссан: нийтийн хуудсанд ч нэвтэрсэн хэвээр", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signUp(page, emails.c, "/");
  for (const path of ["/products", "/categories/knitwear"]) {
    // Better Auth session-ийг өдөрт нэг удаа шинэчилдэг (3 хоногийн настай болгоно), Neon Auth нь session-ийг
    // cookie-д 5 минут кэшлэдэг (устгана). Шинэчлэлт Server Component дотор cookie бичих гэж унадаг байсан.
    await pool.query(
      `update neon_auth.session set "expiresAt" = now() + interval '4 days' where "userId" = (select id from neon_auth."user" where email = $1)`,
      [emails.c],
    );
    await page.context().clearCookies({ name: /session_data$/ });
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Бүртгэлийн цэс" }), path).toBeVisible();
  }
});
