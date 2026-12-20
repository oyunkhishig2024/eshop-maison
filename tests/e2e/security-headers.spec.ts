import { expect, test } from "@playwright/test";

test("хуудас, API хоёулаа аюулгүй байдлын header-тэй", async ({ request }) => {
  for (const path of ["/", "/products", "/robots.txt", "/api/cron/reconcile"]) {
    const res = await request.get(path);
    const h = res.headers();
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"], path).toContain("camera=()");
  }
});

test("cron endpoint нууцгүйгээр 401", async ({ request }) => {
  expect((await request.get("/api/cron/reconcile")).status()).toBe(401);
  expect((await request.get("/api/cron/reconcile", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
});
