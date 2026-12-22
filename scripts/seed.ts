// Каталог, review, ~90 хоногийн захиалгын түүх ачаална.
//   npm run db:seed                  хоосон санд
//   npm run db:seed -- --reset       аппын өгөгдлийг арчаад дахин (neon_auth-д хэзээ ч хүрэхгүй)
//   npm run db:seed -- --catalog-only  зөвхөн ангилал, бараа (review, захиалга үгүй)
// SEED_ANCHOR=2026-12-17 өгвөл огноо тогтмол; өгөөгүй бол өнөөдөр.
import { Pool } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as s from "../src/db/schema.ts";
import { categories, customers, districts, products, reviewAuthors, reviewTemplates, type SeedProduct } from "../src/db/seed-data.ts";
import { vatIncluded } from "../src/lib/vat.ts";
import { EXPRESS_SHIPPING_MNT, FREE_SHIPPING_MNT, STANDARD_SHIPPING_MNT } from "../src/lib/constants.ts";

// VERIFY_MN_MODE=live бол бодит төлбөртэй орчин гэж үзнэ: .env-ээр production DB руу локалаас ачаалахад ч зохиомол захиалга орохгүй.
const production = process.env.VERCEL_ENV === "production" || process.env.VERIFY_MN_MODE === "live";
const reset = process.argv.includes("--reset");
// Зохиомол review, захиалгыг production-д хэзээ ч оруулахгүй.
const catalogOnly = production || process.argv.includes("--catalog-only");

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const anchor = Date.parse(`${process.env.SEED_ANCHOR ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`);

// Тогтмол seed-тэй PRNG (mulberry32): ижил огноонд ижил дэлгүүр гарна.
let seed = 42;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

type Status = s.OrderStatus;
type Line = { slug: string; qty: number; color?: string; size?: string };

const FLOW: Partial<Record<Status, Status[]>> = {
  paid: ["pending", "paid"],
  processing: ["pending", "paid", "processing"],
  shipped: ["pending", "paid", "processing", "shipped"],
  delivered: ["pending", "paid", "processing", "shipped", "delivered"],
  cancelled: ["pending", "cancelled"],
  refunded: ["pending", "paid", "processing", "refunded"],
  partially_refunded: ["pending", "paid", "processing", "shipped", "delivered", "partially_refunded"],
};
const ACTOR: Record<Status, string> = {
  pending: "Хэрэглэгч",
  paid: "Төлбөрийн систем",
  processing: "Дэлгүүр",
  shipped: "Дэлгүүр",
  delivered: "Жолооч",
  cancelled: "Систем",
  refunded: "Дэлгүүр",
  partially_refunded: "Дэлгүүр",
};
const OFFSET_HOURS = [0, 1, 5, 26, 50, 120];

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error("DATABASE_URL_UNPOOLED алга байна.");
  if (production && reset) throw new Error("Production (VERCEL_ENV=production эсвэл VERIFY_MN_MODE=live) дээр --reset хориотой.");
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema: s });

  try {
    await db.transaction(async (tx) => {
      const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(s.products);
      if (count > 0 && !reset) throw new Error(`Санд ${count} бараа байна. Арчиж дахин ачаалах бол: npm run db:seed -- --reset`);
      if (reset)
        await tx.execute(sql`truncate categories, products, product_variants, product_media, carts, cart_items, wishlist_items,
          orders, order_items, order_events, payments, payment_events, refunds, ebarimt_receipts, reviews, ai_usage, rate_limits restart identity cascade`);

      /* ---------- Каталог ---------- */
      const catRows = await tx
        .insert(s.categories)
        .values(categories.map((c, i) => ({ slug: c.slug, name: c.name, description: c.blurb, imageUrl: c.image, position: i })))
        .returning();
      const categoryId = new Map(catRows.map((c) => [c.slug, c.id]));

      const productRows = await tx
        .insert(s.products)
        .values(
          products.map((p, i) => ({
            slug: p.slug,
            name: p.name,
            description: p.description,
            highlights: p.highlights,
            categoryId: categoryId.get(p.category)!,
            brand: "Maison Studio",
            tags: [...(p.isNew ? ["new-arrival"] : []), ...(p.compareAtMnt ? ["sale"] : [])],
            specs: p.specs,
            colors: (p.colors ?? []).map(({ name, hex, image }) => ({ name, hex, image })),
            status: "active" as const,
            position: i,
            createdAt: new Date(anchor - (products.length - i) * DAY),
            updatedAt: new Date(anchor - (products.length - i) * DAY),
          })),
        )
        .returning({ id: s.products.id, slug: s.products.slug });
      const productId = new Map(productRows.map((p) => [p.slug, p.id]));

      // Өнгө × хэмжээ бүрд нэг variant; нөөцийг хувааж, дууссан хэмжээг 0 болгоно.
      const variantValues = products.flatMap((p) => {
        const colors = p.colors ?? [undefined];
        const combos = colors.flatMap((color) => (p.sizes ?? [undefined]).map((size) => ({ color, size })));
        return combos.map(({ color, size }, i) => ({
          productId: productId.get(p.slug)!,
          sku: [p.sku, color?.code, size].filter(Boolean).join("-"),
          color: color?.name ?? null,
          size: size ?? null,
          priceMnt: p.priceMnt,
          compareAtMnt: p.compareAtMnt ?? null,
          stock: size && p.soldOutSizes?.includes(size) ? 0 : Math.max(1, Math.round(p.stock / combos.length) + ((i * 3) % 4) - 1),
          position: i,
        }));
      });
      const variantRows = await tx.insert(s.productVariants).values(variantValues).returning();

      await tx.insert(s.productMedia).values(products.flatMap((p) => p.images.map((url, i) => ({ productId: productId.get(p.slug)!, url, alt: p.name, position: i }))));

      const summary = `${catRows.length} ангилал, ${productRows.length} бараа, ${variantRows.length} variant`;
      if (catalogOnly) return console.log(`Ачаалав: ${summary} (зөвхөн каталог)`);

      /* ---------- Review (дараа нь барааны дундажийг тооцно) ---------- */
      const reviewValues = products.flatMap((p, pi) =>
        Array.from({ length: 3 + (pi % 4) }, (_, i) => {
          const t = reviewTemplates[(pi + i) % reviewTemplates.length];
          return {
            productId: productId.get(p.slug)!,
            authorName: reviewAuthors[(pi * 3 + i) % reviewAuthors.length],
            rating: rand() < 0.75 ? 5 : rand() < 0.8 ? 4 : 3,
            title: t.title,
            body: t.body,
            createdAt: new Date(anchor - (1 + Math.floor(rand() * 120)) * DAY),
          };
        }),
      );
      await tx.insert(s.reviews).values(reviewValues);
      await tx.execute(sql`update products p set rating_avg = r.avg, rating_count = r.n
        from (select product_id, round(avg(rating)::numeric, 1)::real as avg, count(*)::int as n from reviews group by product_id) r
        where r.product_id = p.id`);

      /* ---------- Захиалга ---------- */
      // Хэрэв хүн бүртгүүлсэн байвал (админ нь түрүүлж) түүнд 4 жишээ захиалга өгнө.
      const owner = (
        await tx.execute<{ id: string; name: string; email: string }>(
          sql`select id, name, email from neon_auth."user" order by (role = 'admin') desc nulls last, "createdAt" limit 1`,
        )
      ).rows[0];

      type Draft = { at: number; status: Status; userId: string | null; name: string; email: string; method: s.ShippingMethod; lines: Line[] };
      const drafts: Draft[] = [];
      const randomLine = (p: SeedProduct): Line => ({
        slug: p.slug,
        qty: p.priceMnt < 1_000_000 && rand() < 0.15 ? 2 : 1,
        color: p.colors ? pick(p.colors).name : undefined,
        size: p.sizes ? pick(p.sizes.filter((x) => !p.soldOutSizes?.includes(x))) : undefined,
      });

      if (owner) {
        for (const [daysAgo, status, slugs] of [
          [6, "shipped", ["merino-crew-sweater", "dune-stoneware-vase"]],
          [24, "delivered", ["pleated-linen-table-lamp", "speckled-mug-set"]],
          [44, "delivered", ["waffle-wool-throw"]],
          [73, "refunded", ["everyday-leather-tote"]],
        ] as [number, Status, string[]][]) {
          const lines = slugs.map((slug) => randomLine(products.find((p) => p.slug === slug)!));
          drafts.push({ at: anchor - daysAgo * DAY + 10 * HOUR, status, userId: owner.id, name: owner.name, email: owner.email, method: "standard", lines });
        }
      }

      // Dashboard-ын түүх: 90 хоног, өдөрт ~2–4 захиалга, амралтын өдөр арай их.
      for (let daysAgo = 90; daysAgo >= 1; daysAgo--) {
        const dayStart = anchor - daysAgo * DAY;
        const weekend = [0, 6].includes(new Date(dayStart).getUTCDay());
        const n = Math.round((1.5 + rand() * 2.5) * (weekend ? 1.3 : 1));
        for (let k = 0; k < n; k++) {
          const i = Math.floor(rand() * customers.length);
          const lines = Array.from({ length: 1 + Math.floor(rand() * rand() * 3) }, () => randomLine(pick(products)));
          const r = rand();
          const status: Status =
            daysAgo > 7
              ? r < 0.03 ? "refunded" : r < 0.05 ? "partially_refunded" : r < 0.09 ? "cancelled" : "delivered"
              : daysAgo > 3 ? (r < 0.5 ? "delivered" : "shipped") : r < 0.4 ? "shipped" : r < 0.75 ? "processing" : "paid";
          drafts.push({
            at: dayStart + Math.floor(rand() * 14 * HOUR),
            status,
            userId: null,
            name: customers[i],
            email: `customer${i + 1}@example.com`,
            method: rand() < 0.12 ? "express" : "standard",
            lines,
          });
        }
      }
      drafts.sort((a, b) => a.at - b.at); // id цаг дагаж өснө

      const variantsOf = Map.groupBy(variantRows, (v) => v.productId);
      const built = drafts.map((d) => {
        const items = d.lines.map((l) => {
          const p = products.find((x) => x.slug === l.slug)!;
          const v = variantsOf.get(productId.get(l.slug)!)!.find((x) => x.color === (l.color ?? null) && x.size === (l.size ?? null))!;
          return {
            productId: v.productId,
            variantId: v.id,
            name: p.name,
            sku: v.sku,
            options: [l.color, l.size].filter(Boolean).join(" · ") || null,
            imageUrl: p.colors?.find((c) => c.name === l.color)?.image ?? p.images[0],
            unitPriceMnt: v.priceMnt,
            qty: l.qty,
          };
        });
        const subtotal = items.reduce((sum, it) => sum + it.unitPriceMnt * it.qty, 0);
        const shipping = d.method === "express" ? EXPRESS_SHIPPING_MNT : subtotal >= FREE_SHIPPING_MNT ? 0 : STANDARD_SHIPPING_MNT;
        const total = subtotal + shipping;
        // Хагас буцаалт: эхний мөрийн нэг ширхгийн үнэ (нийт дүнгээс хэтрэхгүй).
        const refunded = d.status === "refunded" ? total : d.status === "partially_refunded" ? Math.min(items[0].unitPriceMnt, total - 1) : 0;
        const events = FLOW[d.status]!.map((status, i) => ({
          status,
          actor: ACTOR[status],
          createdAt: new Date(Math.min(d.at + OFFSET_HOURS[i] * HOUR, anchor)),
        }));
        const phone = `0000${String(1000 + Math.floor(rand() * 9000))}`;
        return {
          order: {
            userId: d.userId,
            email: d.email,
            phone,
            status: d.status,
            subtotalMnt: subtotal,
            shippingMnt: shipping,
            taxMnt: vatIncluded(total), // НӨАТ төлөгч бол үнэд багтсан НӨАТ, үгүй бол 0
            totalMnt: total,
            refundedMnt: refunded,
            shippingMethod: d.method,
            shippingAddress: { name: d.name, phone, city: "Улаанбаатар", district: pick(districts), khoroo: `${1 + Math.floor(rand() * 20)}-р хороо`, detail: `${1 + Math.floor(rand() * 60)}-р байр, ${1 + Math.floor(rand() * 90)} тоот` },
            paymentMethod: d.status === "cancelled" ? null : "QPay",
            carrier: d.status === "shipped" || d.status === "delivered" || d.status === "partially_refunded" ? "Манай жолооч" : null,
            createdAt: new Date(d.at),
            updatedAt: events.at(-1)!.createdAt,
          },
          items,
          events,
        };
      });

      const orderRows = await tx.insert(s.orders).values(built.map((b) => b.order)).returning({ id: s.orders.id, createdAt: s.orders.createdAt });
      orderRows.forEach((r, i) => {
        if (r.createdAt.getTime() !== built[i].order.createdAt.getTime()) throw new Error("RETURNING дараалал зөрлөө"); // доорх id холболтыг хамгаална
      });
      await tx.insert(s.orderItems).values(built.flatMap((b, i) => b.items.map((it) => ({ ...it, orderId: orderRows[i].id }))));
      await tx.insert(s.orderEvents).values(built.flatMap((b, i) => b.events.map((e) => ({ ...e, orderId: orderRows[i].id }))));

      // Төлөгдсөн захиалга бүрд төлбөрийн бүртгэл, буцаалттайд нь refund.
      const paid = built.flatMap((b, i) => (b.order.status === "cancelled" ? [] : [{ ...b, id: orderRows[i].id }]));
      await tx.insert(s.payments).values(
        paid.map((b) => ({
          orderId: b.id,
          invoiceId: `seed-${b.id}`,
          idempotencyKey: `seed-order-${b.id}`,
          requestBody: "{}",
          amountMnt: b.order.totalMnt,
          status: "paid" as const,
          paidAt: b.events[1].createdAt,
          createdAt: b.order.createdAt,
        })),
      );
      const refunds = paid.filter((b) => b.order.refundedMnt > 0);
      if (refunds.length)
        await tx.insert(s.refunds).values(
          refunds.map((b) => ({
            orderId: b.id,
            amountMnt: b.order.refundedMnt,
            reason: "Жишээ буцаалт",
            method: "Банкны шилжүүлэг",
            bankReference: `SEED-${b.id}`,
            createdBy: "seed",
            createdAt: b.events.at(-1)!.createdAt,
          })),
        );

      console.log(`Ачаалав: ${summary}, ${reviewValues.length} review, ${orderRows.length} захиалга${owner ? " (4 нь бүртгэлтэй хэрэглэгчийнх)" : ""}`);
    });
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exitCode = 1;
});
