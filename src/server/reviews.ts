import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { reviewerName, type ReviewInput } from "@/lib/reviews";

// Сэтгэгдэл бичих эрх: тухайн бараатай, өөрийн захиалга хэзээ нэг удаа "delivered" болсон байх.
// Одоогийн төлвөөр биш түүхээр шалгана: хэсэгчлэн буцаасан (partially_refunded) захиалга ч бараагаа хүлээж авсан.
const deliveredOrder = (userId: string, productId: number) => sql`exists (
  select 1 from orders o
  join order_items i on i.order_id = o.id
  join order_events e on e.order_id = o.id and e.status = 'delivered'
  where o.user_id = ${userId} and i.product_id = ${productId})`;

export type SaveReviewResult = { ok: true } | { ok: false; error: string };

export async function saveReview(user: { id: string; name: string }, input: Required<Pick<ReviewInput, "productId" | "rating" | "title" | "body">>): Promise<SaveReviewResult> {
  return db.transaction(async (tx) => {
    const [{ allowed }] = (await tx.execute<{ allowed: boolean }>(sql`select ${deliveredOrder(user.id, input.productId)} as allowed`)).rows;
    if (!allowed) return { ok: false as const, error: "Сэтгэгдлийг зөвхөн хүргэгдсэн захиалгатай бараанд бичнэ." };

    const values = { productId: input.productId, userId: user.id, authorName: reviewerName(user.name), rating: input.rating, title: input.title, body: input.body };
    // Бараа бүрд нэг: дахин бичвэл шинэчилнэ.
    await tx
      .insert(s.reviews)
      .values(values)
      .onConflictDoUpdate({ target: [s.reviews.userId, s.reviews.productId], set: { authorName: values.authorName, rating: values.rating, title: values.title, body: values.body } });
    // Дундаж үнэлгээ, тоог бүх сэтгэгдлээс дахин тооцно (нэмэх, засах аль ч тохиолдолд зөв).
    await tx.execute(sql`update products set
      rating_avg = coalesce((select round(avg(rating)::numeric, 1) from reviews where product_id = ${input.productId}), 0),
      rating_count = (select count(*)::int from reviews where product_id = ${input.productId})
      where id = ${input.productId}`);
    return { ok: true as const };
  });
}

export type OrderReviewState = { delivered: boolean; mine: Map<number, { rating: number; title: string; body: string }> };

/** Захиалгын дэлгэрэнгүйд: энэ захиалгын бараа бүрд хэрэглэгч сэтгэгдэл бичсэн эсэх. `orderId` нь хэрэглэгчийнх байх ёстой. */
export async function getOrderReviewState(userId: string, orderId: number): Promise<OrderReviewState> {
  const [delivered] = (
    await db.execute<{ delivered: boolean }>(sql`select exists (select 1 from orders o join order_events e on e.order_id = o.id and e.status = 'delivered' where o.id = ${orderId} and o.user_id = ${userId}) as delivered`)
  ).rows;
  if (!delivered?.delivered) return { delivered: false, mine: new Map() };
  const items = await db.select({ productId: s.orderItems.productId }).from(s.orderItems).where(eq(s.orderItems.orderId, orderId)).orderBy(asc(s.orderItems.id));
  const productIds = items.flatMap((i) => i.productId ?? []);
  if (!productIds.length) return { delivered: true, mine: new Map() };
  const rows = await db
    .select({ productId: s.reviews.productId, rating: s.reviews.rating, title: s.reviews.title, body: s.reviews.body })
    .from(s.reviews)
    .where(and(eq(s.reviews.userId, userId), inArray(s.reviews.productId, productIds)));
  return { delivered: true, mine: new Map(rows.map((r) => [r.productId, { rating: r.rating, title: r.title, body: r.body }])) };
}
